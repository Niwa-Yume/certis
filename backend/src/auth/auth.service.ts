import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AssetService } from '../asset/asset.service';
import { UserService } from '../user/user.service';

const WRONG_CREDENTIALS =
  'E-mail ou mot de passe incorrect : vérifiez la saisie, ou demandez une invitation à votre maison si vous n’avez pas de compte.';

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly assets: AssetService,
  ) {}

  /**
   * Le client accepte l'invitation de la maison : un mot de passe, et son compte existe (ADR-0017).
   * Pas de pièce d'essai : une vraie pièce l'attend déjà dans sa collection.
   */
  async acceptInvitation(token: string, password: string) {
    const { email } = await this.assets.invitation(token);
    if (await this.userService.findByEmail(email)) {
      throw new ConflictException(
        'Un compte existe déjà avec cet e-mail : connectez-vous, puis ouvrez à nouveau l’invitation pour ajouter la pièce à votre collection.',
      );
    }
    const user = await this.userService.create(email, password);
    // Le jeton présenté lie l'invitation à ce compte : l'e-mail seul ne suffit pas (ADR-0019).
    await this.assets.bindInvitation(token, user);
    return {
      user: { id: user.id, email: user.email },
      accessToken: await this.signToken(user.id, user.email),
    };
  }

  async login(email: string, password: string) {
    const user = await this.userService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException(WRONG_CREDENTIALS);
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException(WRONG_CREDENTIALS);
    }

    const accessToken = await this.signToken(user.id, user.email);

    return {
      accessToken,
    };
  }

  /**
   * Suppression du compte, après vérification du mot de passe : un jeton volé ne suffit pas.
   * 403 et non 401 : la session est valide, seule la confirmation est fausse. Un 401 ferait
   * croire au client que la session a expiré.
   */
  async erase(userId: string, password: string) {
    const user = await this.userService.findWithIssuer(userId);
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      throw new ForbiddenException(
        'Mot de passe incorrect : votre compte n’a pas été supprimé. Saisissez le mot de passe de ce compte.',
      );
    }
    await this.assets.reclaimTrialPieces(userId);
    await this.assets.forgetInvitations(userId);
    await this.userService.erase(userId);
  }

  async me(userId: string) {
    const user = await this.userService.findWithIssuer(userId);
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      issuer: user.issuer && { id: user.issuer.id, name: user.issuer.name },
    };
  }

  private async signToken(userId: string, email: string) {
    return this.jwtService.signAsync(
      {
        sub: userId,
        email,
      },
      {
        algorithm: 'HS256',
      },
    );
  }
}
