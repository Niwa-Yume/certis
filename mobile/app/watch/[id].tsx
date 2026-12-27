import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import axios from 'axios';
import api, { explain, stateOf } from '../../lib/api';
import { signInAgain } from '../../lib/auth';
import { tr } from '../../lib/i18n';
import { longDate, monthYear, registryNumber } from '../../lib/format';
import { PASSAGE } from '../../lib/passage';
import { type Piece, type StoryEvent, SPEC_LABELS, downloadJson } from '../../lib/registry';
import { tileOf, worldOf } from '../../lib/worlds';
import Vitrine, { usePhoto } from '../../components/Vitrine';
import Contact from '../../components/Contact';
import NonceSheet from '../../components/NonceSheet';
import FaceLine, { type Face } from '../../components/Face';
import Handover from '../../components/Handover';
import { Disclosure, Row, Section, Story } from '../../components/Section';
import Service, { type ServiceState } from '../../components/Service';
import Share, { type ShareItem } from '../../components/Share';
import HelpLink from '../../components/HelpLink';
import { BackLink, Button, CopyButton, Identity, IconButton, Notice, State, TextLink, Title, t, useLayout, paper } from '../../components/ui';
import { color, space } from '../../theme/tokens';

type Watch = Piece & {
    id: string; status: string; issuer: { id: string; name: string }; trial: boolean;
    provenance: (StoryEvent & { seq: number })[];
    issuedBy: Face | null; story: string | null; links: { label: string; url: string }[];
    // pending : promise à ce compte, encore à la maison ; cardId : la carte, pour son détenteur.
    pending: boolean; cardId: string | null;
    // À quel titre on la tient : la sienne, en stock dans sa maison, ou confiée par une maison (ADR-0029).
    hold: 'owner' | 'house' | 'retailer' | null;
    // retailer : à qui la maison l'a confiée ; by : la boutique où elle attend son client.
    retailer: { id: string; name: string } | null; by: string | null;
    service: ServiceState; shares: ShareItem[];
    // Les conditions de la maison, lues dans la chaîne ; null si elle n'en a pas fixé (ADR-0026).
    warrantyUntil: string | null; nextService: string | null; serviceYears: number | null; houseContact: boolean;
};
// valid : passeport, chaîne et base concordent (null si la vérification n'a pas pu tourner).
type Loaded = { watch: Watch; valid: boolean | null };

/**
 * Écran 4, la fiche de vie : la pièce, la personne qui l'a émise, son histoire en phrases, la
 * référence, la prochaine révision, la maison. Les preuves viennent en dernier, repliées.
 */
export default function WatchScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { wide, width, height, gutter } = useLayout();
    const [data, setData] = useState<Loaded | null>(null);
    const [failure, setFailure] = useState<unknown>(null);
    const [sheet, setSheet] = useState<'verify' | 'transfer' | null>(null);

    const load = useCallback(async () => {
        setFailure(null);
        try {
            const watch = await api.get(`/assets/${encodeURIComponent(id)}`);
            // La vérification d'intégrité ne doit pas empêcher d'afficher la pièce.
            const valid = watch.data.pending ? null : await api.get(`/assets/${encodeURIComponent(id)}/verify`).then((r) => Boolean(r.data.valid), () => null);
            setData({ watch: watch.data, valid });
        } catch (e) {
            if (axios.isAxiosError(e) && e.response?.status === 401) return router.replace(signInAgain(`/watch/${id}`));
            setFailure(e);
        }
    }, [id, router]);

    useEffect(() => { load(); }, [load]);

    const back = () => (router.canGoBack() ? router.back() : router.replace('/dashboard'));
    const { photo, onError } = usePhoto(data?.watch.imageUrl, data?.watch.imageCutout);
    const [turned, setTurned] = useState(false);
    // Remise acceptée par le client : la pièce n'est plus à nous, ses autres gestes non plus.
    const [handed, setHanded] = useState(false);
    const onDone = useCallback(() => setHanded(true), []);

    if (!data) {
        return (
            <View style={styles.center}>
                {failure ? (
                    <State kind={stateOf(failure)} action={{ label: tr.retry, onPress: load }} />
                ) : (
                    <State kind="loading" />
                )}
            </View>
        );
    }

    const { watch } = data;
    const stolen = watch.status === 'STOLEN';
    const pending = watch.pending;
    const backLabel = watch.hold === 'house' ? tr.piece.backStock : watch.hold === 'retailer' ? tr.entrusted.title : tr.piece.back;
    const mint = watch.provenance.find((e) => e.type === 'MINT')?.at;

    // La vitrine : la moitié gauche sur ordinateur, 55 % de la hauteur sur mobile. Au verso, le passeport.
    const hero = (
        <Vitrine
            photo={photo}
            onError={onError}
            label={`${watch.brand} ${watch.name}`}
            world={worldOf(watch.specs)}
            tile={tileOf(watch.specs)}
            passport={{
                seal: watch.seal, house: watch.issuer.name, reference: watch.reference, name: watch.name,
                state: stolen ? 'stolen' : pending ? 'waiting' : data.valid === false ? 'broken' : 'signed',
                draw: turned, delay: 350,
                label: pending ? tr.claim.waiting : mint ? tr.verify.signedOn(longDate(mint)) : undefined,
            }}
            turned={turned}
            onTurn={() => setTurned((v) => !v)}
            band={stolen ? tr.verify.stolenTitle : undefined}
            width={wide ? Math.round(width / 2) : width}
            // Au comptoir, la remise tient sur le premier écran du téléphone : la photo se fait plus courte.
            height={wide ? height : watch.hold === 'retailer' ? Math.max(240, Math.round(height * 0.32)) : Math.max(360, Math.round(height * 0.55))}
            transitionName={PASSAGE}
        >
            {wide ? null : (
                <View style={styles.backOnPhoto}>
                    <IconButton icon="back" label={backLabel} tone={color.onDeep} onPress={back} />
                </View>
            )}
        </Vitrine>
    );

    // Présenter et céder : sous le nom sur ordinateur, en bas de l'écran sur mobile. Toujours sous la main.
    const actions = pending || handed ? null : (
        <View style={[styles.actions, wide ? null : styles.actionBar]}>
            <Button label={tr.piece.present} variant={watch.hold === 'retailer' ? 'secondary' : 'primary'} onPress={() => setSheet('verify')} style={{ flexGrow: 1, paddingHorizontal: 16 }} />
            {/* Un détaillant remet la pièce à un client ; il ne la cède pas, elle n'est pas à lui. */}
            {stolen || watch.hold === 'retailer' ? null : (
                <Button label={wide ? tr.piece.transfer : tr.piece.transferShort} accessibilityLabel={tr.piece.transfer} variant="secondary" onPress={() => setSheet('transfer')} style={{ paddingHorizontal: 16 }} />
            )}
        </View>
    );

    const content = (
        <View style={[styles.content, { padding: gutter, paddingBottom: wide || !actions ? space.xxl : 120 }]}>
            {wide ? <BackLink label={backLabel} onPress={back} /> : null}
            <Life data={data} actions={wide ? actions : null} back={{ label: backLabel, onPress: () => router.replace('/dashboard') }} handed={handed} onDone={onDone} onChange={load} />
        </View>
    );

    return (
        <View style={[styles.screen, wide ? { flexDirection: 'row' } : null]}>
            {wide ? (
                <>
                    {hero}
                    <ScrollView style={{ flex: 1 }} tabIndex={0}>{content}</ScrollView>
                </>
            ) : (
                <>
                    <ScrollView tabIndex={0}>
                        {hero}
                        {content}
                    </ScrollView>
                    {actions}
                </>
            )}
            <NonceSheet kind={sheet} assetId={watch.id} seal={watch.seal} onClose={() => setSheet(null)} />
        </View>
    );
}

function Life({ data, actions, back, handed, onDone, onChange }: {
    data: Loaded; actions: ReactNode; back: { label: string; onPress: () => void }; handed: boolean; onDone: () => void; onChange: () => void;
}) {
    const { wide } = useLayout();
    const { watch } = data;
    const stolen = watch.status === 'STOLEN';
    const owned = watch.hold === 'owner';
    // Partager, prouver, déclarer un vol : au propriétaire et à la maison, tant que la pièce est chez eux.
    const keeper = !handed && (owned || watch.hold === 'house');
    const handover = <Handover assetId={watch.id} cardId={watch.cardId} back={back} onDone={onDone} />;

    return (
        <View style={{ gap: space.lg }}>
            <View style={{ gap: space.sm }}>
                <Title size={wide ? 38 : 28}>{watch.name}</Title>
                <Identity brand={watch.brand} reference={watch.reference} />
                <Text style={[t.body, t.medium, { color: stolen ? color.refused : color.ink }]}>
                    {handed ? tr.activation.badge : watch.pending ? tr.handover.status : watch.hold === 'retailer' && !stolen ? tr.entrusted.status : tr.piece.status[stolen ? 'STOLEN' : watch.trial ? 'TRIAL' : 'ACTIVE']}
                </Text>
            </View>
            {actions}

            {watch.issuedBy ? <FaceLine face={watch.issuedBy} house={watch.issuer.name} /> : null}
            {watch.trial ? <Notice tone="info" message={tr.piece.trialNote} /> : null}
            {watch.pending ? <Notice tone="info" message={tr.handover.waiting(watch.by ?? watch.issuer.name)} /> : null}
            {/* Volée : le fait daté et le geste pour la déclarer retrouvée, avant tout le reste. */}
            {stolen && keeper ? <Theft watch={watch} onChange={onChange} /> : null}
            {/* Chez le détaillant, la remise passe devant : il n'ouvre cette fiche que pour ça. */}
            {watch.hold === 'retailer' && !handed ? (stolen ? <Notice message={tr.verify.stolenTitle} /> : <Text style={t.body}>{tr.entrusted.note(watch.issuer.name)}</Text>) : null}
            {watch.hold === 'retailer' && !stolen ? handover : null}
            {watch.hold === 'retailer' && data.valid === false ? <Notice message={tr.piece.altered} /> : null}
            {watch.retailer && !handed ? <Entrusted assetId={watch.id} shop={watch.retailer.name} onChange={onChange} /> : null}

            <Section title={tr.piece.story}>
                <Story events={watch.provenance} house={watch.issuer.name} />
            </Section>

            {/* Remise après l'histoire : la preuve de traçabilité passe avant l'action. */}
            {watch.hold === 'house' ? handover : null}

            {watch.story ? (
                <Section title={tr.piece.reference}>
                    <Text style={t.body}>{watch.story}</Text>
                </Section>
            ) : null}

            {/* La garantie part de la remise et suit la montre : sa date vient de la chaîne signée. */}
            {watch.warrantyUntil ? (
                <Section title={tr.piece.warranty}>
                    <Text style={t.body}>{(new Date(watch.warrantyUntil) > new Date() ? tr.piece.warrantyBody : tr.piece.warrantyOver)(longDate(watch.warrantyUntil))}</Text>
                </Section>
            ) : null}

            {/* Écran 5 : la révision, pour le propriétaire seulement. */}
            {!stolen && owned ? (
                <Section title={tr.service.section}>
                    <Service assetId={watch.id} service={watch.service} nextService={watch.nextService ? monthYear(watch.nextService) : null} years={watch.serviceYears} onChange={onChange} />
                </Section>
            ) : null}

            {/* La maison n'apprend qui porte la montre que si la personne le dit. */}
            {owned && !watch.trial ? (
                <Section title={tr.contact.section}>
                    <Contact assetId={watch.id} house={watch.issuer.name} allowed={watch.houseContact} onChange={onChange} />
                </Section>
            ) : null}

            {/* Écran 6 : rien n'est public sans lui. */}
            {keeper ? (
                <Section title={tr.share.section}>
                    <Share assetId={watch.id} shares={watch.shares} onChange={onChange} />
                </Section>
            ) : null}

            {watch.links.length ? (
                <Section title={tr.piece.about}>
                    {watch.links.map((link) => (
                        <TextLink key={link.url} label={link.label} onPress={() => Linking.openURL(link.url)} />
                    ))}
                </Section>
            ) : null}

            <Section title={tr.piece.specs}>
                <Row label={tr.spec.reference}>
                    <Text selectable style={[t.body, t.figures]}>{watch.reference}</Text>
                    <CopyButton value={watch.reference} what={tr.spec.reference} />
                </Row>
                {SPEC_LABELS.map(([key, label]) => (watch.specs[key] ? (
                    <Row key={key} label={label}><Text style={[t.body, { textAlign: 'right', flexShrink: 1 }]}>{watch.specs[key]}</Text></Row>
                ) : null))}
            </Section>

            {keeper ? <Proofs data={data} /> : null}
            {watch.hold === 'retailer' && !handed ? <Text style={t.small}>{tr.entrusted.lost(watch.issuer.name)}</Text> : null}
            {keeper && !stolen ? <Theft watch={watch} onChange={onChange} /> : null}
            <HelpLink />
        </View>
    );
}

/** Côté maison : la boutique où se trouve la pièce, et le geste pour la reprendre (ADR-0029). */
function Entrusted({ assetId, shop, onChange }: { assetId: string; shop: string; onChange: () => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const takeBack = async () => {
        setBusy(true);
        setError(null);
        try {
            await api.put('/house/entrusted', { assetIds: [assetId], retailerId: null });
            onChange();
        } catch (e) {
            setError(explain(e, tr.retailers.failed));
        } finally {
            setBusy(false);
        }
    };
    return (
        <Section title={tr.retailers.where}>
            <Text style={t.body}>{tr.retailers.whereBody(shop)}</Text>
            {error ? <Notice message={error} /> : null}
            <Button label={tr.retailers.takeBack} variant="secondary" loading={busy} onPress={takeBack} style={{ alignSelf: 'flex-start' }} />
        </Section>
    );
}

/** Le volet technique : intégrité, n° d'inscription, fichier de preuve. */
function Proofs({ data }: { data: Loaded }) {
    const { watch, valid } = data;
    const text = valid === true ? tr.piece.intact : valid === false ? tr.piece.altered : tr.piece.unknown;
    // Pour un expert : le fichier que lit le vérificateur indépendant (tools/verify), sans Certis.
    const download = async () => {
        const { data: proof } = await api.get(`/assets/${watch.id}/history`);
        downloadJson(`certis-preuve-${registryNumber(watch.id).replace(/ /g, '-')}.json`, proof);
    };
    return (
        <Disclosure title={tr.piece.proofs} hint={tr.verify.proofsHint}>
            <Text style={[t.body, valid === false ? { color: color.refused } : null]}>{text}</Text>
            <Row label={tr.verify.registry}><Text selectable style={[t.body, t.figures]}>{registryNumber(watch.id)}</Text></Row>
            <Text style={t.small}>{tr.piece.independent}</Text>
            {Platform.OS === 'web' ? <TextLink label={tr.piece.download} onPress={download} /> : null}
        </Disclosure>
    );
}

/** Déclaration de vol puis de restitution, en deux temps pour éviter l'erreur (ADR-0006). */
function Theft({ watch, onChange }: { watch: Watch; onChange: () => void }) {
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const stolen = watch.status === 'STOLEN';
    const declare = async () => {
        setBusy(true);
        setError(null);
        try {
            await api.post(`/assets/${watch.id}/${stolen ? 'recovered' : 'stolen'}`);
            setConfirming(false);
            onChange();
        } catch (e) {
            setError(explain(e, tr.piece.reportFailed));
        } finally {
            setBusy(false);
        }
    };
    const since = [...watch.provenance].reverse().find((e) => e.type === 'STOLEN_REPORTED')?.at;

    if (stolen) {
        return (
            <View accessibilityLiveRegion="polite" style={{ gap: space.md }}>
                <Notice message={`${tr.piece.stolenSince(since ? longDate(since) : '')} : ${tr.piece.stolenBody}`} />
                <Button label={tr.piece.recover} variant="secondary" loading={busy} onPress={declare} style={{ alignSelf: 'flex-start' }} />
                {error ? <Notice message={error} /> : null}
            </View>
        );
    }
    return confirming ? (
        <View style={styles.alert}>
            <Text style={t.body}>{tr.piece.reportBody}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                <Button label={tr.piece.reportConfirm} variant="danger" loading={busy} onPress={declare} />
                <Button label={tr.piece.cancel} variant="secondary" onPress={() => setConfirming(false)} />
            </View>
            {error ? <Notice message={error} /> : null}
        </View>
    ) : (
        <TextLink label={tr.piece.report} tone={color.refused} onPress={() => setConfirming(true)} />
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, ...paper },
    center: { flex: 1, justifyContent: 'center', ...paper },
    backOnPhoto: { position: 'absolute', top: space.sm, left: space.sm, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 2 },
    content: { width: '100%', maxWidth: 560 + 2 * space.xxl, gap: space.lg },
    alert: { gap: space.md, padding: space.lg, backgroundColor: color.card, borderRadius: 2 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    actionBar: {
        position: 'absolute', left: 0, right: 0, bottom: 0, flexWrap: 'nowrap',
        paddingHorizontal: space.md, paddingTop: 12, paddingBottom: space.md, backgroundColor: color.paper, borderTopWidth: 1, borderColor: color.hairline,
    },
});
