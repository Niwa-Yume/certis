import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { shortDate } from '../lib/format';
import { type EventType, describeEvent } from '../lib/registry';
import { color, space, typeScale } from '../theme/tokens';
import { Icon, Title, t, transition } from './ui';

/** Une partie de la fiche, sous un filet : la même forme chez le propriétaire et chez l'acheteur. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <View style={styles.section}>
            <Title level={2} size={typeScale.section}>{title}</Title>
            {children}
        </View>
    );
}

export type StoryEvent = { type: EventType; at: string; note?: string; you?: boolean };

/** L'histoire, du plus ancien au plus récent : la date en colonne, le fait, puis ce que la maison a écrit. */
export function Story({ events, house }: { events: StoryEvent[]; house: string }) {
    return (
        <View role="list">
            {events.map((e, i) => {
                const d = describeEvent(e.type, { issuer: house, note: e.note, you: e.you });
                return (
                    <View key={i} role="listitem" style={[styles.event, i ? styles.ruled : null]}>
                        <Text style={[t.body, t.figures, styles.date]}>{shortDate(e.at)}</Text>
                        <View style={{ flex: 1 }}>
                            <Text style={[t.body, t.medium, e.type === 'STOLEN_REPORTED' ? { color: color.refused } : null]}>{d.label}</Text>
                            {d.note ? <Text style={t.small}>{d.note}</Text> : null}
                        </View>
                    </View>
                );
            })}
        </View>
    );
}

/** Un volet fermé par défaut : les preuves n'encombrent pas ceux qui n'en ont pas besoin. */
export function Disclosure({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
    const [open, setOpen] = useState(false);
    return (
        <View style={styles.section}>
            <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} style={styles.disclosure}>
                <View style={{ flex: 1 }}>
                    <Text style={t.section}>{title}</Text>
                    <Text style={t.small}>{hint}</Text>
                </View>
                <View style={[{ transform: [{ rotate: open ? '180deg' : '0deg' }] }, transition('transform')]}>
                    <Icon name="down" size={20} />
                </View>
            </Pressable>
            {open ? <View style={{ gap: space.md }}>{children}</View> : null}
        </View>
    );
}

/** Un libellé et sa valeur, sur une ligne quand la place le permet. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <View style={styles.row}>
            <Text style={t.small}>{label}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 }}>{children}</View>
        </View>
    );
}

const styles = StyleSheet.create({
    section: { gap: space.md, paddingTop: space.lg, borderTopWidth: 1, borderColor: color.hairline },
    event: { flexDirection: 'row', gap: space.md, paddingVertical: 12 },
    ruled: { borderTopWidth: 1, borderColor: color.hairline },
    date: { width: 92, color: color.slate },
    disclosure: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.md, minHeight: 44 },
});
