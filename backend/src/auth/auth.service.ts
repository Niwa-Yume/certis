import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@prisma/client';
import { AssetService } from '../asset/asset.service';
import { NonceService } from '../nonce/nonce.service';
import { PrismaService } from '../prisma/prisma.service';
import { TransferService } from '../transfer/transfer.service';
import { ClaimAccountDto } from '../transfer/dto/claim.dto';
import { RetailerService } from '../retailer/retailer.service';
import { UserService } from '../user/user.service';
import { newRecoveryCode, recoveryDigest } from './recovery-code';

const WRONG_CREDENTIALS =
  'E-mail ou mot de passe incorrect : vérifiez la saisie, ou choisissez un nouveau mot de passe avec votre code de secours.';
// La même réponse pour un code faux, un e-mail inconnu et un compte sans code : rien ne se devine.
const WRONG_CODE =
  'E-mail ou code de secours incorrect : vérifiez la saisie. Le code compte vingt signes et ne sert qu’une fois.';
const accountExists = () =>
  new ConflictException(
    'Un compte existe déjà avec cet e-mail : connectez-vous, puis acceptez la pièce.',
  );

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly assets: AssetService,
    private readonly nonces: NonceService,
    private readonly transfers: TransferService,
    private readonly retailers: RetailerService,
    private readonly prisma: PrismaService,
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
    // Le jeton présenté lie l'invitation à ce compte : l'e-mail seul ne suffit pas (ADR-0019).
    return this.open(email, password, (user) =>
      this.assets.bindInvitation(token, user),
    );
  }

  /** Le détaillant ouvre le lien de la maison : un mot de passe, et ses pièces confiées l'attendent (ADR-0029). */
  async acceptRetailer(token: string, password: string) {
    const { email } = await this.retailers.open(token);
    if (await this.userService.findByEmail(email)) {
      throw new ConflictException(
        'Un compte existe déjà avec cet e-mail : connectez-vous, puis ouvrez à nouveau ce lien.',
      );
    }
    return this.open(email, password, (user) =>
      this.retailers.bind(token, user),
    );
  }

  /** Un compte neuf, son code de secours, et ce que son lien lui donne. */
  private async open(
    email: string,
    password: string,
    bind: (user: { id: string; email: string }) => Promise<unknown>,
  ) {
    const recoveryCode = newRecoveryCode();
    const user = await this.userService.create(
      email,
      password,
      recoveryDigest(recoveryCode),
    );
    await bind(user);
    return {
      user: { id: user.id, email: user.email },
      accessToken: await this.signToken(user.id, user.email),
      recoveryCode,
    };
  }

  /**
   * L'acheteur de seconde main n'a pas de compte : le QR de cession lui en ouvre un (ADR-0025).
   * Le compte et la cession tiennent dans la même transaction : si la montre ne passe pas, le compte n'existe pas.
   */
  async claimWithAccount(
    assetId: string,
    { nonce, email, password, houseContact }: ClaimAccountDto,
  ) {
    // Le QR d'abord : sans lui, on n'apprend pas si un e-mail a un compte.
    await this.nonces.peek(nonce, assetId, 'TRANSFER');
    if (await this.userService.findByEmail(email)) throw accountExists();
    const recoveryCode = newRecoveryCode();
    const passwordHash = await bcrypt.hash(password, 10);
    const { user, claimed } = await this.prisma
      .$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email,
            passwordHash,
            recoveryHash: recoveryDigest(recoveryCode),
          },
        });
        const claimed = await this.transfers.claimIn(
          tx,
          assetId,
          nonce,
          user.id,
          houseContact ?? false,
        );
        return { user, claimed };
      })
      .catch((error: unknown) => {
        // Deux créations simultanées avec le même e-mail : la base n'en garde qu'une.
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        )
          throw accountExists();
        throw error;
      });
    return {
      ...claimed,
      accessToken: await this.signToken(user.id, user.email),
      recoveryCode,
    };
  }

  /** Mot de passe perdu : le code de secours en fixe un nouveau, une fois, et un nouveau code le remplace (ADR-0027). */
  async recover(email: string, code: string, password: string) {
    const recoveryCode = newRecoveryCode();
    const user = await this.userService.recover(
      email,
      recoveryDigest(code),
      password,
      recoveryDigest(recoveryCode),
    );
    if (!user) throw new UnauthorizedException(WRONG_CODE);
    return {
      accessToken: await this.signToken(user.id, user.email),
      recoveryCode,
    };
  }

  /** Un nouveau code, qui annule le précédent. Le mot de passe est redemandé : un jeton volé ne suffit pas. */
  async renewRecoveryCode(userId: string, password: string) {
    const user = await this.userService.findWithIssuer(userId);
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      throw new ForbiddenException(
        'Mot de passe incorrect : aucun code n’a été créé. Saisissez le mot de passe de ce compte.',
      );
    }
    const recoveryCode = newRecoveryCode();
    await this.userService.setRecovery(userId, recoveryDigest(recoveryCode));
    return { recoveryCode };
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
    await this.userService.erase(userId, (tx) =>
      this.retailers.forget(tx, userId),
    );
  }

  async me(userId: string) {
    const user = await this.userService.findWithIssuer(userId);
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      recovery: user.recoveryHash !== null,
      retailer: user.retailers.length > 0,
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
