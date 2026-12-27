import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import api, { explain } from '../lib/api';
import { glue, tr } from '../lib/i18n';
import { space } from '../theme/tokens';
import { Button, Notice, TextField, TextLink, t } from './ui';

type Found = { id: string; name: string; reference: string };

/** Montre en main : son numéro gravé ouvre la bonne fiche, même parmi dix montres d'une même référence (ADR-0029). */
export default function FindPiece() {
    const router = useRouter();
    const [serial, setSerial] = useState('');
    const [found, setFound] = useState<Found[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const open = (id: string) => router.push(`/watch/${id}`);
    const find = async () => {
        setBusy(true);
        setError(null);
        setFound([]);
        try {
            const { data } = await api.post<Found[]>('/assets/find', { serial: serial.trim() });
            if (data.length === 1) return open(data[0].id);
            setFound(data);
        } catch (e) {
            setError(explain(e, tr.find.failed));
        } finally {
            setBusy(false);
        }
    };
    return (
        <View style={styles.block}>
            <TextField
                label={tr.find.label} hint={tr.find.hint} value={serial} onChangeText={setSerial}
                autoCapitalize="characters" autoComplete="off" autoCorrect={false} maxLength={64}
                onSubmitEditing={() => serial.trim() && find()}
            />
            {error ? <Notice tone="info" message={error} /> : null}
            {found.length ? (
                <View accessibilityLiveRegion="polite">
                    <Text style={t.body}>{tr.find.several}</Text>
                    {found.map((p) => <TextLink key={p.id} label={glue(`${p.name}, ${p.reference}`)} onPress={() => open(p.id)} style={{ alignSelf: 'flex-start' }} />)}
                </View>
            ) : null}
            <Button label={tr.find.open} variant="secondary" loading={busy} disabled={!serial.trim()} onPress={find} style={{ alignSelf: 'flex-start' }} />
        </View>
    );
}

const styles = StyleSheet.create({
    block: { gap: space.md, maxWidth: 420, marginBottom: space.xl },
});
