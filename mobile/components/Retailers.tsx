import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useFocusEffect } from 'expo-router';
import api, { explain } from '../lib/api';
import { longDate, registryNumber } from '../lib/format';
import { glue, tr } from '../lib/i18n';
import { color, space, typeScale } from '../theme/tokens';
import LinkCode from './LinkCode';
import { Button, Check, Notice, TextField, TextLink, Title, t, useLayout } from './ui';

type Shop = { id: string; name: string; email: string; state: 'invited' | 'expired' | 'active'; entrusted: number; sold: number; lastSale: string | null };
export type Stocked = { id: string; name: string; reference: string; retailer: { id: string; name: string } | null };

// Au-delà, la liste ne se parcourt plus : on cherche. Une maison peut avoir des centaines de pièces en stock.
const SHOWN = 12;

/**
 * Les détaillants de la maison (ADR-0029) : leur ouvrir un accès, choisir les pièces qu'on leur confie,
 * retirer l'accès. Des nombres de remises, jamais un nom de client.
 */
export default function Retailers({ stock, onChange }: { stock: Stocked[]; onChange: () => void }) {
    const [shops, setShops] = useState<Shop[] | null>(null);
    const [adding, setAdding] = useState(false);
    // Le jeton n'est rendu qu'une fois : le lien reste à l'écran jusqu'au prochain geste.
    const [link, setLink] = useState<{ id: string; url: string } | null>(null);
    const load = useCallback(() => {
        api.get('/house/retailers').then((res) => setShops(res.data), () => undefined);
    }, []);
    useFocusEffect(load);
    if (!shops) return null;

    const refresh = () => { load(); onChange(); };
    const shown = (data: { id: string; token: string }) => {
        setAdding(false);
        setLink({ id: data.id, url: Linking.createURL('/retailer', { queryParams: { token: data.token } }) });
        load();
    };
    return (
        <View style={styles.block}>
            <Title level={2} size={typeScale.section}>{tr.retailers.title}</Title>
            <Text style={[t.body, styles.text]}>{tr.retailers.intro}</Text>
            {shops.length ? (
                <View role="list">
                    {shops.map((shop) => (
                        <ShopRow key={shop.id} shop={shop} stock={stock} link={link?.id === shop.id ? link.url : null} onLink={shown} onChange={refresh} />
                    ))}
                </View>
            ) : null}
            {adding
                ? <NewShop onLink={shown} onCancel={() => setAdding(false)} />
                : <Button label={tr.retailers.add} variant="secondary" onPress={() => { setLink(null); setAdding(true); }} style={{ alignSelf: 'flex-start' }} />}
        </View>
    );
}

/** Un geste envoyé à l'API : son attente, et son refus dit sur place. */
function useAct() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const act = async (go: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await go();
        } catch (e) {
            setError(explain(e, tr.retailers.failed));
        } finally {
            setBusy(false);
        }
    };
    return { busy, error, act };
}

type OnLink = (data: { id: string; token: string }) => void;

function NewShop({ onLink, onCancel }: { onLink: OnLink; onCancel: () => void }) {
    const { busy, error, act } = useAct();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const create = () => act(async () => onLink((await api.post('/house/retailers', { name: name.trim(), email: email.trim() })).data));
    return (
        <View style={styles.form}>
            <TextField label={tr.retailers.name} hint={tr.retailers.nameHint} value={name} onChangeText={setName} autoComplete="off" maxLength={80} />
            <TextField label={tr.retailers.email} hint={tr.retailers.emailHint} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="off" />
            {error ? <Notice message={error} /> : null}
            <View style={styles.buttons}>
                <Button label={tr.retailers.create} loading={busy} disabled={!name.trim() || !email.trim()} onPress={create} />
                <Button label={tr.piece.cancel} variant="secondary" onPress={onCancel} />
            </View>
        </View>
    );
}

function ShopRow({ shop, stock, link, onLink, onChange }: { shop: Shop; stock: Stocked[]; link: string | null; onLink: OnLink; onChange: () => void }) {
    const { compact } = useLayout();
    const { busy, error, act } = useAct();
    const [open, setOpen] = useState<'pieces' | 'withdraw' | null>(null);
    const active = shop.state === 'active';
    const renew = () => act(async () => onLink((await api.post(`/house/retailers/${shop.id}/invitation`)).data));
    const withdraw = () => act(async () => { await api.delete(`/house/retailers/${shop.id}`); onChange(); });
    return (
        <View role="listitem" style={styles.shop}>
            <View style={{ flexDirection: compact ? 'column' : 'row', gap: compact ? space.sm : space.lg, justifyContent: 'space-between' }}>
                <View style={{ gap: 2, flexShrink: 1 }}>
                    <Text style={[t.body, t.strong]}>{glue(shop.name)}</Text>
                    <Text style={t.small}>{shop.email}</Text>
                    <Text style={[t.body, t.figures]}>{active ? tr.retailers.entrusted(shop.entrusted) : tr.retailers[shop.state as 'invited' | 'expired']}</Text>
                    {shop.sold && shop.lastSale ? <Text style={[t.body, t.figures]}>{tr.retailers.sold(shop.sold, longDate(shop.lastSale))}</Text> : null}
                </View>
                {open ? null : (
                    <View style={[styles.buttons, { alignItems: 'center' }]}>
                        {active
                            ? <Button label={tr.retailers.choose} variant="secondary" disabled={!stock.length} onPress={() => setOpen('pieces')} />
                            : link ? null : <Button label={tr.retailers.renew} variant="secondary" loading={busy} onPress={renew} />}
                        <TextLink label={tr.retailers.withdraw} tone={color.slate} onPress={() => setOpen('withdraw')} />
                    </View>
                )}
            </View>
            {link ? <LinkCode value={link} hint={tr.retailers.linkHint} copy={tr.retailers.link} label={shop.name} /> : null}
            {error ? <Notice message={error} /> : null}
            {open === 'pieces' ? <Pieces shop={shop} stock={stock} onClose={() => setOpen(null)} onChange={onChange} /> : null}
            {open === 'withdraw' ? (
                <View style={styles.form}>
                    <Text style={t.body}>{tr.retailers.withdrawBody(shop.name)}</Text>
                    <View style={styles.buttons}>
                        <Button label={tr.retailers.withdraw} variant="danger" loading={busy} onPress={withdraw} />
                        <Button label={tr.piece.cancel} variant="secondary" onPress={() => setOpen(null)} />
                    </View>
                </View>
            ) : null}
        </View>
    );
}

/** Le stock, à cocher : ce qui est coché est à la boutique. Une pièce déjà confiée ailleurs le dit, et change de boutique. */
function Pieces({ shop, stock, onClose, onChange }: { shop: Shop; stock: Stocked[]; onClose: () => void; onChange: () => void }) {
    const { busy, error, act } = useAct();
    const [search, setSearch] = useState('');
    const [moved, setMoved] = useState<Record<string, boolean>>({});
    const there = (p: Stocked) => moved[p.id] ?? p.retailer?.id === shop.id;
    const words = search.trim().toLowerCase().split(/\s+/);
    // Celles qui y sont déjà d'abord : on les voit sans chercher, même dans un grand stock.
    const sorted = [...stock].sort((a, b) => Number(b.retailer?.id === shop.id) - Number(a.retailer?.id === shop.id));
    const found = sorted.filter((p) => {
        const text = `${p.name} ${p.reference} ${registryNumber(p.id)}`.toLowerCase();
        return words.every((word) => text.includes(word));
    });
    const save = () => act(async () => {
        const changed = stock.filter((p) => there(p) !== (p.retailer?.id === shop.id));
        for (const [ids, retailerId] of [[changed.filter(there), shop.id], [changed.filter((p) => !there(p)), null]] as const) {
            if (ids.length) await api.put('/house/entrusted', { assetIds: ids.map((p) => p.id), retailerId });
        }
        onChange();
        onClose();
    });
    return (
        <View style={styles.form}>
            <Title level={3} size={typeScale.section}>{tr.retailers.chooseTitle(shop.name)}</Title>
            <Text style={t.body}>{tr.retailers.chooseHint}</Text>
            {stock.length > SHOWN ? <TextField label={tr.retailers.search} value={search} onChangeText={setSearch} autoCapitalize="none" autoComplete="off" autoCorrect={false} /> : null}
            <View>
                {found.slice(0, SHOWN).map((p) => (
                    <Check
                        key={p.id}
                        label={glue(p.name)}
                        hint={[p.reference, registryNumber(p.id), p.retailer && p.retailer.id !== shop.id ? tr.retailers.at(p.retailer.name) : ''].filter(Boolean).join(', ')}
                        checked={there(p)}
                        disabled={busy}
                        onChange={(on) => setMoved((m) => ({ ...m, [p.id]: on }))}
                    />
                ))}
            </View>
            {found.length ? null : <Text style={t.body} accessibilityLiveRegion="polite">{tr.retailers.noMatch}</Text>}
            {found.length > SHOWN ? <Text style={t.small}>{tr.retailers.more(found.length - SHOWN)}</Text> : null}
            {error ? <Notice message={error} /> : null}
            <View style={styles.buttons}>
                <Button label={tr.retailers.save} loading={busy} onPress={save} />
                <Button label={tr.piece.cancel} variant="secondary" onPress={onClose} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    block: { gap: space.md, marginBottom: space.xl, paddingTop: space.lg, borderTopWidth: 1, borderColor: color.hairline },
    text: { maxWidth: 640 },
    shop: { gap: space.md, paddingVertical: space.md, borderTopWidth: 1, borderColor: color.hairline },
    form: { gap: space.md, maxWidth: 560 },
    buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
