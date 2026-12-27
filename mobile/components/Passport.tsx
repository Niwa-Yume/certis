import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import axios from 'axios';
import api from '../lib/api';
import { clock, longDate, registryNumber, shortDate } from '../lib/format';
import { tr } from '../lib/i18n';
import { type EventType, type Specs, downloadJson } from '../lib/registry';
import { verrou } from '../lib/son';
import { tileOf, worldOf } from '../lib/worlds';
import { color, motion, space, typeScale } from '../theme/tokens';
import FaceLine, { type Face } from './Face';
import { Disclosure, Section, Story } from './Section';
import Showcase from './Showcase';
import Verdict from './Verdict';
import { Button, Identity, Notice, TextField, TextLink, Title, t, useReducedMotion } from './ui';

/** Réponse de POST /assets/:id/authenticate quand passeport, chaîne et registre concordent. */
export type Verification = {
    valid: true;
    verifiedAt: string;
    status: 'ACTIVE' | 'STOLEN';
    // Pièce d'essai (ADR-0012) : à dire avant tout, pour qu'aucun acheteur ne s'y trompe.
    trial: boolean;
    imageCutout: boolean;
    seal: string;
    // La personne de la maison qui a émis le passeport, hors signature (null si la maison ne l'a pas renseignée).
    issuedBy: Face | null;
    // Tout ce que voit l'acheteur vient du passeport signé par la maison (ADR-0004).
    passport: {
        issuer: { id: string; name: string };
        validFrom: string;
        credentialSubject: {
            id: string; brand: string; model: string; name: string; reference: string;
            specs: Specs; image: string | null;
        };
    };
    // Absents d'un partage sans histoire : le propriétaire n'a montré que le passeport (ADR-0018).
    warrantyUntil?: string | null;
    provenance?: { type: EventType; at: string; note?: string }[];
    proof?: { passport: string; events: { seq: number; hash: string }[]; anchors: unknown[]; keys: string };
    stolenAt?: string;
};

/**
 * Écran 7, côté acheteur : le passeport se trace, puis la vitrine se retourne sur la montre à comparer.
 * La réponse tient en une ligne ; le vol est un aplat rouge, avant tout le reste. La cryptographie reste
 * dans le volet « Preuves », fermé par défaut.
 */
export default function Passport({ result, nonce }: { result: Verification; nonce?: string }) {
    const reduced = useReducedMotion();
    const piece = result.passport.credentialSubject;
    const house = result.passport.issuer.name;
    const stolen = result.status === 'STOLEN';
    const stolenAt = result.stolenAt ?? [...(result.provenance ?? [])].reverse().find((e) => e.type === 'STOLEN_REPORTED')?.at;

    // Le passeport d'abord, le temps que la figure se referme ; puis la photo. Une pièce volée montre sa photo
    // tout de suite, barrée de rouge : l'alerte n'attend pas une animation.
    const [turned, setTurned] = useState(!stolen);
    useEffect(() => {
        if (stolen || reduced === null || !piece.image) return;
        verrou(reduced ? 0 : motion.draw);
        const timer = setTimeout(() => setTurned(false), reduced ? 0 : motion.draw + 900);
        return () => clearTimeout(timer);
    }, [stolen, reduced, piece.image]);

    const checkedAt = tr.verify.checkedAt(shortDate(result.verifiedAt), clock(result.verifiedAt));
    return (
        <Showcase
            imageUrl={piece.image}
            cutout={result.imageCutout}
            label={`${piece.name}, ${house}`}
            world={worldOf(piece.specs)}
            tile={tileOf(piece.specs)}
            passport={{ seal: result.seal, house, reference: piece.reference, name: piece.name, label: tr.verify.signedOn(longDate(result.passport.validFrom)), state: stolen ? 'stolen' : 'verified', draw: !stolen }}
            turned={turned}
            band={stolen ? tr.verify.stolenTitle : undefined}
        >
            {result.trial ? <Notice tone="info" message={tr.verify.trial} /> : null}
            {stolen ? (
                <>
                    <Verdict tone="alarm" title={tr.verify.stolenTitle} lines={[tr.verify.stolen(stolenAt ? longDate(stolenAt) : ''), tr.verify.stolenBody]} note={checkedAt} />
                    <Text style={[t.body, { color: color.slate }]}>{tr.verify.verifiedBy(house)}</Text>
                </>
            ) : (
                <Verdict tone="verified" title={tr.verify.verified} lines={[tr.verify.issuedBy(house)]} note={checkedAt} />
            )}

            <View style={{ gap: space.xs }}>
                <Title level={2} size={typeScale.section}>{piece.name}</Title>
                <Identity brand={piece.brand} reference={piece.reference} />
            </View>
            <Text style={[t.body, { color: color.slate }]}>{tr.verify.proves}</Text>
            {nonce && !stolen ? <Text style={[t.body, { color: color.slate }]}>{tr.verify.same}</Text> : null}
            {result.issuedBy ? <FaceLine face={result.issuedBy} house={house} /> : null}

            {/* Le seul lien entre la montre et son passeport : le numéro gravé. Il exige le QR présenté en
                personne, pas un lien partagé. */}
            {nonce ? <SerialCheck assetId={piece.id} nonce={nonce} /> : null}

            {result.provenance ? (
                <Section title={tr.verify.history}>
                    <Story events={result.provenance} house={house} />
                    {/* La garantie, lue dans la chaîne signée : l'acheteur sait si elle court encore (ADR-0026). */}
                    {result.warrantyUntil ? <Text style={[t.body, t.medium]}>{(new Date(result.warrantyUntil) > new Date() ? tr.verify.warranty : tr.verify.warrantyOver)(longDate(result.warrantyUntil))}</Text> : null}
                </Section>
            ) : null}

            {stolen ? null : (
                <Section title={tr.verify.buyTitle}>
                    <View role="list" style={{ gap: space.md }}>
                        {tr.verify.buySteps.map((step, i) => (
                            <View key={step} role="listitem" style={{ flexDirection: 'row', gap: space.md }}>
                                <Text style={[t.body, t.strong, t.figures, { width: 16 }]}>{i + 1}</Text>
                                <Text style={[t.body, { flex: 1 }]}>{step}</Text>
                            </View>
                        ))}
                    </View>
                </Section>
            )}

            {result.proof ? <Proofs result={result} /> : null}
        </Showcase>
    );
}

/** Le volet technique : signatures, chaîne, fichier de preuve. */
function Proofs({ result }: { result: Verification }) {
    const proof = result.proof!;
    const piece = result.passport.credentialSubject;
    const kid = (JSON.parse(atob(proof.passport.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))) as { kid: string }).kid;
    const head = proof.events[proof.events.length - 1]?.hash ?? '';
    const rows = [
        [tr.verify.registry, registryNumber(piece.id)],
        [tr.verify.signature, tr.verify.signatureValue],
        [tr.verify.issuerKey, `${kid.slice(0, 16)}…`],
        [tr.verify.chainHead, `${head.slice(0, 16)}…`],
    ];
    return (
        <Disclosure title={tr.verify.proofs} hint={tr.verify.proofsHint}>
            {rows.map(([label, value]) => (
                <View key={label}>
                    <Text style={t.small}>{label}</Text>
                    <Text selectable style={[t.code, { color: color.ink }]}>{value}</Text>
                </View>
            ))}
            <Text style={t.small}>{tr.verify.independent}</Text>
            {Platform.OS === 'web' ? (
                <TextLink
                    label={tr.verify.download}
                    onPress={() => downloadJson(`certis-preuve-${registryNumber(piece.id).replace(/ /g, '-')}.json`, { passport: proof.passport, events: proof.events, anchors: proof.anchors })}
                />
            ) : null}
        </Disclosure>
    );
}

/**
 * L'acheteur lit le numéro gravé et le compare à l'empreinte du passeport. Le serveur ne répond
 * que « correspond » ou non, 5 fois au plus pour ce QR (ADR-0005). Jamais demandé au propriétaire.
 */
function SerialCheck({ assetId, nonce }: { assetId: string; nonce: string }) {
    const [serial, setSerial] = useState('');
    const [busy, setBusy] = useState(false);
    const [answer, setAnswer] = useState<{ match: boolean } | { error: string } | null>(null);
    const compare = async () => {
        if (!serial.trim()) return;
        setBusy(true);
        try {
            const { data } = await api.post(`/assets/${assetId}/serial-check`, { nonce, serial });
            setAnswer(data);
        } catch (e) {
            const status = axios.isAxiosError(e) ? e.response?.status : undefined;
            setAnswer({ error: status === 429 ? tr.verify.serialLimit : status === 403 ? tr.verify.serialExpired : tr.verify.serialError });
        } finally {
            setBusy(false);
        }
    };
    return (
        <Section title={tr.verify.serialTitle}>
            <Text style={[t.body, { color: color.slate }]}>{tr.verify.serialBody}</Text>
            <TextField label={tr.verify.serialLabel} value={serial} onChangeText={setSerial} autoCapitalize="characters" onSubmitEditing={compare} />
            <Button label={tr.verify.serialAction} variant="secondary" loading={busy} disabled={!serial.trim()} onPress={compare} style={{ alignSelf: 'flex-start' }} />
            {!answer ? null : 'match' in answer ? (
                <Notice message={answer.match ? tr.verify.serialMatch : tr.verify.serialMismatch} tone={answer.match ? 'verified' : 'refused'} />
            ) : (
                <Notice message={answer.error} tone="info" />
            )}
        </Section>
    );
}
