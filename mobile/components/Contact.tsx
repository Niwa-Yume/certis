import { useState } from 'react';
import { Text, View } from 'react-native';
import api, { explain } from '../lib/api';
import { tr } from '../lib/i18n';
import { space } from '../theme/tokens';
import { Check, Notice, t } from './ui';

/** Le contact laissé à la maison, relu et changé depuis la fiche. L'état affiché est celui du serveur (ADR-0026). */
export default function Contact({ assetId, house, allowed, onChange }: { assetId: string; house: string; allowed: boolean; onChange: () => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const set = async (next: boolean) => {
        setBusy(true);
        setError(null);
        try {
            await api.put(`/assets/${assetId}/contact`, { allowed: next });
            onChange();
        } catch (e) {
            setError(explain(e, tr.contact.failed));
        } finally {
            setBusy(false);
        }
    };
    return (
        <View style={{ gap: space.md }}>
            <Text style={t.body} accessibilityLiveRegion="polite">{allowed ? tr.contact.on : tr.contact.off}</Text>
            <Check label={tr.contact.allow(house)} hint={tr.contact.hint} checked={allowed} disabled={busy} onChange={set} />
            {error ? <Notice message={error} /> : null}
        </View>
    );
}
