import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import axios from 'axios';
import { useFocusEffect, useRouter } from 'expo-router';
import api, { explain, stateOf } from '../lib/api';
import { glue, tr } from '../lib/i18n';
import { ACCESS_TOKEN_KEY, signInAgain } from '../lib/auth';
import { passTo } from '../lib/passage';
import type { Piece } from '../lib/registry';
import { deleteItemAsync } from '../lib/storage';
import { shade, tileOf, worldOf } from '../lib/worlds';
import Avis from '../components/Avis';
import FindPiece from '../components/FindPiece';
import HelpLink from '../components/HelpLink';
import House from '../components/House';
import RecoveryCode from '../components/RecoveryCode';
import Retailers from '../components/Retailers';
import ServiceQueue from '../components/ServiceQueue';
import Vitrine, { usePhoto } from '../components/Vitrine';
import { Button, Container, Identity, Notice, State, TextField, TextLink, Title, Wordmark, t, transition, useLayout, web, paper } from '../components/ui';
import { color, space, typeScale } from '../theme/tokens';

type Asset = Piece & {
    id: string; status: string;
    // Pièce d'essai donnée à l'inscription (ADR-0012) : elle ne vaut pour aucune montre réelle.
    trial: boolean;
    // Promise par une maison, pas encore remise (ADR-0017).
    pending?: boolean;
    // En stock dans sa maison, ou à soi ; `retailer` : la boutique à qui la maison l'a confiée (ADR-0029).
    hold?: 'house' | 'owner' | null; retailer?: { id: string; name: string } | null;
};
type Me = { role: 'OWNER' | 'ISSUER'; issuer: { name: string } | null; recovery: boolean; retailer: boolean };

export default function DashboardScreen() {
    const router = useRouter();
    const { size, wide } = useLayout();
    const [assets, setAssets] = useState<Asset[] | null>(null);
    const [me, setMe] = useState<Me | null>(null);
    // Les pièces confiées à un détaillant : elles ne sont pas à lui, et passent avant les siennes.
    const [entrusted, setEntrusted] = useState<Asset[]>([]);
    const [failure, setFailure] = useState<unknown>(null);

    const load = useCallback(() => {
        let cancelled = false;
        setFailure(null);
        // Le rôle décide de l'écran : seul un émetteur inscrit des pièces (ADR-0003).
        const role = api.get('/auth/me').then(async (res) => {
            const pieces = res.data.retailer ? (await api.get('/entrusted')).data : [];
            if (cancelled) return;
            setMe(res.data);
            setEntrusted(pieces);
        });
        Promise.all([api.get('/assets'), role])
            .then(([res]) => !cancelled && setAssets(res.data))
            .catch((e) => {
                if (cancelled) return;
                if (axios.isAxiosError(e) && e.response?.status === 401) return router.replace(signInAgain('/dashboard'));
                setFailure(e);
            });
        return () => { cancelled = true; };
    }, [router]);

    // Rechargée à chaque retour sur l'écran : une pièce reçue ou inscrite apparaît sans rafraîchir.
    useFocusEffect(load);

    const logout = async () => {
        await deleteItemAsync(ACCESS_TOKEN_KEY);
        router.replace('/');
    };

    const issuer = me?.role === 'ISSUER' ? me.issuer?.name ?? 'Émetteur' : null;
    const shop = me?.retailer ?? false;
    const count = assets?.length ?? 0;
    // Une collection d'une ou deux pièces les montre en grand ; un stock se parcourt en colonnes.
    const grid = (pieces: Asset[], atShop = false) => {
        const n = pieces.length;
        const columns = size === 'compact' || n === 1 ? 1 : size === 'medium' || n === 2 ? 2 : 3;
        return (
            <View role="list" style={styles.grid}>
                {pieces.map((asset) => (
                    <View key={asset.id} role="listitem" style={{ width: `${100 / columns}%`, padding: space.sm }}>
                        <Card asset={asset} atShop={atShop} large={n === 1 && wide} tall={n > 2 ? 340 : wide ? 560 : 420} onOpen={(photo) => passTo(photo, () => router.push(`/watch/${asset.id}`))} />
                    </View>
                ))}
            </View>
        );
    };

    const tally = (
        <Text style={[t.body, t.figures, { color: color.slate }]}>
            {assets ? (count === 0 ? tr.piece.none : tr.piece.count(count)) : ' '}
        </Text>
    );

    return (
        <ScrollView style={paper} contentContainerStyle={{ paddingBottom: 72 }}>
            <Container style={styles.bar}>
                <Wordmark />
                <TextLink label={tr.piece.signOut} tone={color.ink} onPress={logout} />
            </Container>

            <Container style={styles.head}>
                <View style={{ gap: space.xs, flexShrink: 1 }}>
                    <Title size={wide ? typeScale.display : 32}>{issuer ? tr.piece.workshop : shop ? tr.entrusted.title : tr.piece.title}</Title>
                    {issuer ? <Text style={[t.body, { color: color.slate }]}>{tr.piece.issuerTag(issuer)}</Text>
                        : shop ? (entrusted.length ? <Text style={[t.body, t.figures, { color: color.slate }]}>{tr.entrusted.count(entrusted.length)}</Text> : null)
                        : tally}
                </View>
                {issuer ? <Button label={tr.piece.register} onPress={() => router.push('/watch/new')} /> : null}
            </Container>

            <Container>
                <Avis />
                {issuer ? <><ServiceQueue /><House /></> : null}
                {issuer && assets ? (
                    <Retailers
                        stock={assets.flatMap(({ id, name, reference, hold, retailer }) => (hold === 'house' ? [{ id, name, reference, retailer: retailer ?? null }] : []))}
                        onChange={load}
                    />
                ) : null}
                {shop && entrusted.length > 1 ? <FindPiece /> : null}
                {shop && assets ? (entrusted.length ? grid(entrusted, true) : <State kind="empty" title={tr.entrusted.empty} body={tr.entrusted.emptyBody} />) : null}
                {shop && count ? <View style={[styles.stock, { marginTop: space.xxl }]}><Title level={2} size={typeScale.section}>{tr.piece.title}</Title>{tally}</View> : null}
                {issuer ? <View style={styles.stock}><Title level={2} size={typeScale.section}>{tr.piece.stock}</Title>{tally}</View> : null}
                {issuer && count > 1 ? <FindPiece /> : null}
                {failure ? (
                    <State kind={stateOf(failure)} action={{ label: tr.retry, onPress: load }} />
                ) : !assets ? (
                    <State kind="loading" />
                ) : count === 0 ? shop ? null : (
                    <State kind="empty" {...(issuer ? { title: tr.piece.emptyStock, body: tr.piece.emptyStockBody } : {})} />
                ) : (
                    grid(assets)
                )}
            </Container>

            <Container style={styles.account}>
                <HelpLink />
                {me?.recovery ? <RecoveryCode again /> : null}
                <EraseAccount onErased={logout} />
            </Container>
        </ScrollView>
    );
}

/**
 * Droit à l'effacement (RGPD) : deux temps et le mot de passe, l'action est irréversible.
 * Le serveur refuse tant que le compte détient des pièces, et le dit.
 */
function EraseAccount({ onErased }: { onErased: () => void }) {
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const erase = async () => {
        setBusy(true);
        setError(null);
        try {
            await api.delete('/auth/me', { data: { password } });
            onErased();
        } catch (e) {
            setError(explain(e, tr.erase.failed));
        } finally {
            setBusy(false);
        }
    };

    if (!open) return <TextLink label={tr.erase.title} tone={color.slate} onPress={() => setOpen(true)} />;
    return (
        <View style={styles.erase}>
            <Title level={2} size={typeScale.section}>{tr.erase.title}</Title>
            <Text style={t.body}>{tr.erase.body}</Text>
            <TextField label={tr.login.password} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
            {error ? <Notice message={error} /> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                <Button label={tr.erase.confirm} variant="danger" loading={busy} disabled={!password} onPress={erase} />
                <Button label={tr.piece.cancel} variant="secondary" onPress={() => { setOpen(false); setPassword(''); setError(null); }} />
            </View>
        </View>
    );
}

/** Une pièce : sa photo dans la teinte de son cadran, son nom, son état en un mot. Toute la surface ouvre la fiche. */
function Card({ asset, atShop, large, tall, onOpen }: { asset: Asset; atShop: boolean; large: boolean; tall: number; onOpen: (photo: unknown) => void }) {
    const { photo, onError } = usePhoto(asset.imageUrl, asset.imageCutout);
    const frame = useRef<View>(null);
    const [wide, setWide] = useState(0);
    const stolen = asset.status === 'STOLEN';
    const status = asset.pending ? tr.handover.status
        : asset.retailer ? tr.retailers.at(asset.retailer.name)
        : atShop && !stolen ? tr.entrusted.status
        : tr.piece.status[stolen ? 'STOLEN' : asset.trial ? 'TRIAL' : 'ACTIVE'];
    return (
        <Pressable
            onPress={() => onOpen(frame.current)}
            accessibilityRole="link"
            style={large ? styles.large : styles.card}
        >
            {(s) => (
                <>
                    <View ref={frame} onLayout={(e) => setWide(Math.round(e.nativeEvent.layout.width))} style={[styles.photo, { height: tall, backgroundColor: shade(worldOf(asset.specs)) }, large ? { flex: 1.35 } : null]}>
                        {/* La même pièce que sur la fiche, déjà éclairée. Sans photo, son passeport : jamais l'image d'une autre montre. */}
                        {wide ? (
                            <Vitrine
                                photo={photo} onError={onError} label={`${asset.brand} ${asset.name}`} world={worldOf(asset.specs)} tile={tileOf(asset.specs)}
                                passport={{ seal: asset.seal, name: asset.name, reference: asset.reference, house: asset.brand, state: asset.pending ? 'waiting' : 'signed' }}
                                turned={false} width={wide} height={tall}
                            />
                        ) : null}
                    </View>
                    <View style={[{ gap: space.xs }, large ? styles.beside : null]}>
                        <Text
                            style={[
                                t.large,
                                { fontSize: large ? 38 : typeScale.section, lineHeight: large ? 43 : 27, textDecorationLine: 'underline' },
                                web({ textDecorationThickness: 1, textUnderlineOffset: large ? 8 : 5, textDecorationColor: (s as { hovered?: boolean }).hovered ? 'currentColor' : 'transparent' }),
                                transition('text-decoration-color'),
                            ]}
                        >
                            {glue(asset.name)}
                        </Text>
                        <Identity brand={asset.brand} reference={asset.reference} />
                        <Text style={[t.body, t.medium, stolen ? { color: color.refused } : null]}>{status}</Text>
                        {large ? <Text style={[t.body, t.medium, styles.open]}>{tr.piece.open}</Text> : null}
                    </View>
                </>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 72 },
    head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.lg, paddingTop: space.lg, paddingBottom: space.xl },
    stock: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: space.md, paddingTop: space.lg, paddingBottom: space.lg, borderTopWidth: 1, borderColor: color.hairline },
    grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -space.sm, rowGap: space.xl },
    card: { gap: space.md },
    large: { flexDirection: 'row', alignItems: 'stretch', gap: space.xxl },
    photo: { overflow: 'hidden' },
    beside: { flex: 1, justifyContent: 'center' },
    open: { alignSelf: 'flex-start', marginTop: space.lg, paddingVertical: 11, paddingHorizontal: space.lg, borderWidth: 1, borderColor: color.slate, borderRadius: 2 },
    account: { marginTop: space.xxl, gap: space.md },
    erase: { gap: space.md, maxWidth: 520, paddingTop: space.lg, borderTopWidth: 1, borderColor: color.hairline },
});
