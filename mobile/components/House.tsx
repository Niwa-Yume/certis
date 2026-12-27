import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import api, { explain } from '../lib/api';
import { monthYear } from '../lib/format';
import { glue, tr } from '../lib/i18n';
import { color, space, typeScale } from '../theme/tokens';
import { Disclosure } from './Section';
import { Button, Notice, TextField, TextLink, Title, t, useLayout } from './ui';

type Overview = {
    warrantyMonths: number | null; resaleWarrantyMonths: number | null; serviceYears: number | null;
    inStock: number; withOwners: number; resold: number; serviceDue: number; stolen: number;
    contacts: { email: string; resold: boolean; nextService: string | null; piece: { id: string; name: string; reference: string } }[];
};

/**
 * Ce que la maison gagne après la vente (ADR-0026) : ses montres en circulation, en nombres, et les
 * propriétaires qui ont choisi de lui laisser leur contact. Rien d'autre : elle ne sait pas qui porte le reste.
 */
export default function House() {
    const { compact } = useLayout();
    const [view, setView] = useState<Overview | null>(null);
    const load = useCallback(() => {
        api.get('/house').then((res) => setView(res.data), () => undefined);
    }, []);
    useFocusEffect(load);
    if (!view) return null;

    const rows: [string, number][] = [
        [tr.house.withOwners, view.withOwners],
        [tr.house.resold, view.resold],
        [tr.house.serviceDue, view.serviceDue],
        [tr.house.stolen, view.stolen],
    ];
    return (
        <View style={styles.block}>
            <View style={{ flexDirection: compact ? 'column' : 'row', columnGap: space.xxl, rowGap: space.xl }}>
                <View style={{ flex: compact ? undefined : 1, gap: space.md }}>
                    <Title level={2} size={typeScale.section}>{tr.house.title}</Title>
                    <View role="list">
                        {rows.map(([label, n]) => (
                            <View key={label} role="listitem" style={styles.row}>
                                <Text style={t.body}>{label}</Text>
                                <Text style={[t.body, t.strong, t.figures]}>{n}</Text>
                            </View>
                        ))}
                    </View>
                    <Text style={t.small}>{tr.house.private}</Text>
                </View>
                <View style={{ flex: compact ? undefined : 1, gap: space.md }}>
                    <Title level={2} size={typeScale.section}>{tr.house.contacts}</Title>
                    {view.contacts.length ? (
                        <View role="list">
                            {view.contacts.map((c) => (
                                <View key={c.piece.id} role="listitem" style={styles.contact}>
                                    <Text style={[t.body, t.strong]}>{glue(c.piece.name)}</Text>
                                    <Text style={[t.small, t.figures]}>{c.piece.reference}</Text>
                                    <Text style={t.small}>{c.resold ? tr.house.second : tr.house.first}{c.nextService ? `. ${tr.house.due(monthYear(c.nextService))}.` : '.'}</Text>
                                    <TextLink label={tr.house.write(c.email)} onPress={() => Linking.openURL(`mailto:${c.email}`)} />
                                </View>
                            ))}
                        </View>
                    ) : <Text style={[t.body, { color: color.slate }]}>{tr.house.noContacts}</Text>}
                </View>
            </View>
            <Disclosure title={tr.house.terms} hint={tr.house.termsHint}>
                <Terms view={view} onSaved={load} />
            </Disclosure>
        </View>
    );
}

// Vide : rien n'est promis. Une saisie qui n'est pas un nombre part telle quelle : l'API dit quel champ corriger.
const number = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : text.trim() || null);

function Terms({ view, onSaved }: { view: Overview; onSaved: () => void }) {
    const [months, setMonths] = useState(view.warrantyMonths?.toString() ?? '');
    const [resale, setResale] = useState(view.resaleWarrantyMonths?.toString() ?? '');
    const [years, setYears] = useState(view.serviceYears?.toString() ?? '');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ tone: 'info' | 'refused'; text: string } | null>(null);
    const save = async () => {
        setBusy(true);
        setMessage(null);
        try {
            await api.put('/house', { warrantyMonths: number(months), resaleWarrantyMonths: number(resale), serviceYears: number(years) });
            setMessage({ tone: 'info', text: tr.house.saved });
            onSaved();
        } catch (e) {
            setMessage({ tone: 'refused', text: explain(e, tr.house.failed) });
        } finally {
            setBusy(false);
        }
    };
    return (
        <View style={{ gap: space.md, maxWidth: 420 }}>
            <TextField label={tr.house.warranty} hint={tr.house.warrantyHint} value={months} onChangeText={setMonths} keyboardType="number-pad" />
            <TextField label={tr.house.resaleWarranty} hint={tr.house.resaleWarrantyHint} value={resale} onChangeText={setResale} keyboardType="number-pad" />
            <TextField label={tr.house.years} hint={tr.house.yearsHint} value={years} onChangeText={setYears} keyboardType="number-pad" />
            {message ? <Notice tone={message.tone} message={message.text} /> : null}
            <Button label={tr.house.save} variant="secondary" loading={busy} onPress={save} style={{ alignSelf: 'flex-start' }} />
        </View>
    );
}

const styles = StyleSheet.create({
    block: { gap: space.xl, marginBottom: space.xl },
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: 12, borderTopWidth: 1, borderColor: color.hairline },
    contact: { paddingVertical: 12, borderTopWidth: 1, borderColor: color.hairline },
});
