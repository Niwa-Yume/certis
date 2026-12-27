import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../lib/api';
import { longDate, monthYear } from '../lib/format';
import { type NoticeKind, glue, tr } from '../lib/i18n';
import { color, space, typeScale } from '../theme/tokens';
import RecoveryCode from './RecoveryCode';
import { TextLink, Title, t } from './ui';

type Item = { kind: NoticeKind; assetId?: string; piece?: string; house?: string; at?: string; dueBack?: string | null };

/**
 * Ce qu'il faut savoir en ouvrant l'app (ADR-0026) : des faits datés, du plus pressant au moins pressant.
 * Une liste à sa place plutôt qu'une fenêtre par-dessus l'écran : rien ne coupe le geste en cours, et
 * chaque avis disparaît de lui-même quand le fait n'est plus vrai.
 */
export default function Avis() {
    const router = useRouter();
    const [items, setItems] = useState<Item[]>([]);
    // Un échec se tait : la collection, elle, dit déjà si le serveur ne répond pas.
    const load = useCallback(() => {
        api.get('/notices').then((res) => setItems(res.data), () => undefined);
    }, []);
    useFocusEffect(load);

    if (!items.length) return null;
    return (
        <View style={styles.block}>
            <Title level={2} size={typeScale.section}>{tr.notices.title}</Title>
            <View role="list">
                {items.map((item) => {
                    const at = item.at ?? '';
                    const [title, body] = tr.notices.text[item.kind]({
                        piece: item.piece ?? '', house: item.house ?? '',
                        date: at ? (item.kind === 'serviceDue' ? monthYear : longDate)(at) : '',
                        back: item.dueBack ? longDate(item.dueBack) : null,
                    });
                    return (
                        <View key={`${item.kind}${item.assetId ?? ''}${at}`} role="listitem" style={styles.item}>
                            <View style={{ flex: 1, minWidth: 240, gap: 2 }}>
                                <Text style={[t.body, t.strong, item.kind === 'stolen' ? { color: color.refused } : null]}>{glue(title)}</Text>
                                <Text style={t.body}>{glue(body)}</Text>
                            </View>
                            {item.kind === 'recovery' ? (
                                <RecoveryCode onDone={load} />
                            ) : item.assetId ? (
                                <TextLink label={tr.notices.open} onPress={() => router.push(`/watch/${item.assetId}`)} />
                            ) : null}
                        </View>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    block: { gap: space.sm, marginBottom: space.xl },
    item: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.lg, rowGap: space.sm, paddingVertical: space.md, borderTopWidth: 1, borderColor: color.hairline },
});
