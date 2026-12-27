import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import QRCode from 'react-native-qrcode-svg';
import api, { explain } from '../lib/api';
import { tr } from '../lib/i18n';
import { clock, longDate } from '../lib/format';
import { color, palette, space } from '../theme/tokens';
import { Button, Check, Choices, CopyButton, Notice, Settle, TextLink, t } from './ui';

export type ShareItem = { id: string; history: boolean; expiresAt: string };
const HOURS = [1, 24, 168] as const;

/**
 * Écran 6 : le contrôle. Rien n'est public tant que le propriétaire ne crée pas de lien ; il en
 * choisit la durée et ce qu'il montre, et l'arrête quand il veut (ADR-0018).
 */
export default function Share({ assetId, shares, onChange }: { assetId: string; shares: ShareItem[]; onChange: () => void }) {
    const [hours, setHours] = useState<(typeof HOURS)[number]>(24);
    const [history, setHistory] = useState(false);
    const [link, setLink] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const act = async (run: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await run();
            onChange();
        } catch (e) {
            setError(explain(e, tr.share.failed));
        } finally {
            setBusy(false);
        }
    };
    const create = () => act(async () => {
        const { data } = await api.post(`/assets/${assetId}/shares`, { hours, history });
        setLink(Linking.createURL('/share', { queryParams: { t: data.token } }));
    });
    const stop = (id: string) => act(async () => {
        await api.delete(`/assets/${assetId}/shares/${id}`);
        setLink(null);
    });

    return (
        <View style={{ gap: space.md }}>
            <Text style={t.body}>{tr.share.intro}</Text>
            <Choices label={tr.share.duration} options={HOURS} value={hours} onChange={setHours} name={(h) => tr.share.hours[h]} />
            <Check label={tr.share.history} hint={tr.share.historyHint} checked={history} onChange={setHistory} />
            {error ? <Notice message={error} /> : null}
            <Button label={tr.share.create} variant="secondary" loading={busy} onPress={create} style={{ alignSelf: 'flex-start' }} />

            {link ? (
                <Settle style={styles.code}>
                    {/* Encre sur fond clair, de nuit aussi : tous les lecteurs ne lisent pas un QR inversé. */}
                    <View accessible accessibilityRole="image" accessibilityLabel={`QR : ${tr.share.link}`} style={styles.qr}>
                        <QRCode value={link} size={180} color={palette.light.ink} backgroundColor={palette.light.card} />
                    </View>
                    <View style={{ flex: 1, minWidth: 200, gap: space.sm }}>
                        <Text selectable numberOfLines={1} style={[t.code, { color: color.ink }]}>{link}</Text>
                        <CopyButton value={link} what={tr.share.link} />
                    </View>
                </Settle>
            ) : null}

            {shares.length ? (
                <View style={{ gap: space.sm }}>
                    <Text style={[t.body, t.strong]}>{tr.share.active}</Text>
                    {shares.map((s) => (
                        <View key={s.id} style={styles.row}>
                            <Text style={[t.small, { flex: 1 }]}>
                                {tr.share.until(`${longDate(s.expiresAt)}, ${clock(s.expiresAt)}`)}, {s.history ? tr.share.withHistory : tr.share.withoutHistory}
                            </Text>
                            <TextLink label={tr.share.stop} tone={color.refused} onPress={() => stop(s.id)} />
                        </View>
                    ))}
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    code: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
    qr: { padding: space.md, backgroundColor: palette.light.card },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
});
