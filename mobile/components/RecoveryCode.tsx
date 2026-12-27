import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import api, { explain } from '../lib/api';
import { tr } from '../lib/i18n';
import { color, space, typeScale } from '../theme/tokens';
import { Button, CopyButton, Notice, Settle, TextField, TextLink, Title, t } from './ui';

/** Le code, montré une seule fois (ADR-0027). Certis n'en garde que l'empreinte. */
export function CodeShown({ code, onKept }: { code: string; onKept?: () => void }) {
    return (
        <Settle style={styles.shown}>
            <Title level={2} size={typeScale.section} live>{tr.recovery.title}</Title>
            <Text style={t.body}>{tr.recovery.body}</Text>
            <View style={styles.code}>
                <Text selectable nativeID="recovery-code" style={[t.large, t.figures, { fontSize: 21, lineHeight: 30, flexShrink: 1 }]}>{code}</Text>
                <CopyButton value={code} what={tr.recovery.what} />
            </View>
            <Text style={t.small}>{tr.recovery.advice}</Text>
            {onKept ? <Button label={tr.recovery.kept} onPress={onKept} style={{ alignSelf: 'flex-start' }} /> : null}
        </Settle>
    );
}

/** Créer un code, ou remplacer le sien : le mot de passe est redemandé. */
export default function RecoveryCode({ again = false, onDone }: { again?: boolean; onDone?: () => void }) {
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState('');
    const [code, setCode] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const make = async () => {
        setBusy(true);
        setError(null);
        try {
            const { data } = await api.post('/auth/recovery-code', { password });
            setCode(data.recoveryCode);
            setPassword('');
        } catch (e) {
            setError(explain(e, tr.recovery.failed));
        } finally {
            setBusy(false);
        }
    };
    const close = () => { setOpen(false); setCode(null); onDone?.(); };

    const label = again ? tr.recovery.again : tr.recovery.make;
    if (code) return <CodeShown code={code} onKept={close} />;
    // Déjà un code : le remplacer est rare, un lien suffit.
    if (!open && again) return <TextLink label={label} tone={color.slate} onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start' }} />;
    if (!open) return <Button label={label} variant="secondary" onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start' }} />;
    return (
        <View style={styles.form}>
            <Text style={t.body}>{tr.recovery.ask}</Text>
            <TextField label={tr.login.password} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" onSubmitEditing={() => password && make()} />
            {error ? <Notice message={error} /> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                <Button label={label} loading={busy} disabled={!password} onPress={make} />
                <Button label={tr.piece.cancel} variant="secondary" onPress={() => { setOpen(false); setPassword(''); setError(null); }} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    form: { gap: space.md, maxWidth: 520, width: '100%' },
    shown: { gap: space.md, width: '100%', maxWidth: 560, padding: space.lg, backgroundColor: color.card, borderRadius: 2 },
    code: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.md, paddingVertical: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: color.hairline },
});
