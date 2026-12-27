import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import axios from 'axios';
import api, { explain } from '../../lib/api';
import { isoDay } from '../../lib/format';
import { glue, tr } from '../../lib/i18n';
import { tileOf, worldOf } from '../../lib/worlds';
import Vitrine from '../../components/Vitrine';
import { BackLink, Button, Container, Identity, Notice, TextField, Title, t, transition, useLayout, web, paper } from '../../components/ui';
import { color, space, typeScale } from '../../theme/tokens';

const FIELDS = ['brand', 'model', 'reference', 'name', 'serial', 'movement', 'case', 'dial', 'bracelet', 'imageUrl', 'soldAt', 'warrantyUntil', 'ownerEmail'] as const;
type Form = Record<(typeof FIELDS)[number], string>;
const EMPTY = Object.fromEntries(FIELDS.map((field) => [field, ''])) as Form;

/** Une référence du catalogue (GET /catalog) : sourcée sur le site de la marque. */
type Entry = {
    brand: string; model: string; name: string; reference: string;
    movement: string; case: string; dial: string; bracelet: string; source: string;
    photo?: { imageUrl: string; imageCutout: boolean };
};

const matches = (entry: Entry, query: string) =>
    query.split(/\s+/).every((word) => `${entry.brand} ${entry.model} ${entry.name} ${entry.reference} ${entry.dial}`.toLowerCase().includes(word));

// Les copier-coller depuis un site marchand embarquent souvent des espaces invisibles.
const clean = (value: string) => value.replace(/[\u200B-\u200D\u2060\uFEFF\u00A0]/g, ' ').trim();

/** Réservé aux émetteurs (ADR-0003) : ils signent le passeport de la pièce qu'ils ont examinée. */
export default function NewWatchScreen() {
    const router = useRouter();
    const { wide, height } = useLayout();
    const [room, setRoom] = useState(0); // largeur de la vitrine
    const tall = Math.max(520, Math.min(760, height - 48));
    const [form, setForm] = useState<Form>(EMPTY);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [handedTo, setHandedTo] = useState<string | null>(null);
    const [catalog, setCatalog] = useState<Entry[]>([]);
    const [query, setQuery] = useState('');
    const [picked, setPicked] = useState<Entry | null>(null);
    const set = (field: keyof Form) => (value: string) => setForm((f) => ({ ...f, [field]: value }));

    // Sans catalogue (réseau), le formulaire reste utilisable à la main.
    useEffect(() => { api.get('/catalog').then((res) => setCatalog(res.data), () => undefined); }, []);
    const results = useMemo(() => {
        const q = clean(query).toLowerCase();
        return q.length < 2 ? [] : catalog.filter((entry) => matches(entry, q)).slice(0, 10);
    }, [catalog, query]);

    const pick = (entry: Entry) => {
        setForm((f) => ({
            ...f,
            brand: entry.brand, model: entry.model, name: entry.name, reference: entry.reference,
            movement: entry.movement, case: entry.case, dial: entry.dial, bracelet: entry.bracelet,
            imageUrl: entry.photo?.imageUrl ?? '',
        }));
        setPicked(entry);
        setQuery('');
        setError(null);
    };

    const back = () => (router.canGoBack() ? router.back() : router.replace('/dashboard'));

    const submit = async () => {
        const data = Object.fromEntries(FIELDS.map((k) => [k, clean(form[k])]).filter(([, v]) => v)) as Partial<Form>;
        if (!data.brand || !data.model || !data.reference || !data.name || !data.serial) {
            return setError(tr.mint.missing);
        }
        if (data.imageUrl && !/^(https?:\/\/|\/public\/)/.test(data.imageUrl)) {
            return setError(tr.mint.badPhoto);
        }
        for (const field of ['soldAt', 'warrantyUntil'] as const) {
            if (!data[field]) continue;
            const day = isoDay(data[field]);
            if (!day) return setError(tr.mint.badDate(data[field]));
            data[field] = day;
        }
        setLoading(true);
        setError(null);
        try {
            // Une photo reprise du catalogue est détourée ou non : on garde cette indication.
            const cutout = picked?.photo && data.imageUrl === picked.photo.imageUrl ? { imageCutout: picked.photo.imageCutout } : {};
            const res = await api.post('/assets', { ...data, ...cutout });
            // Remise à son acheteur : la pièce quitte le stock de l'émetteur.
            if (data.ownerEmail) {
                setHandedTo(data.ownerEmail);
                setForm(EMPTY);
                setPicked(null);
            } else {
                router.replace(`/watch/${res.data.id}`);
            }
        } catch (e) {
            if (axios.isAxiosError(e) && e.response?.status === 401) return router.replace('/login');
            setError(explain(e, tr.mint.failed));
        } finally {
            setLoading(false);
        }
    };

    // Les exemples viennent du catalogue de la maison, jamais d'une montre inventée.
    const sample = catalog[0];
    const example = (value?: string) => (value ? tr.mint.example(value) : undefined);
    const group = (title: string) => <Title level={2} size={typeScale.section} style={styles.group}>{title}</Title>;
    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, ...paper }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 72 }}>
                <Container style={[styles.layout, { flexDirection: wide ? 'row' : 'column' }]}>
                    <View style={styles.form}>
                        <BackLink label={tr.piece.backStock} onPress={back} />
                        <View style={{ gap: space.sm }}>
                            <Title size={wide ? 38 : 30}>{tr.mint.title}</Title>
                            <Text style={[t.body, { color: color.slate }]}>{tr.mint.body}</Text>
                        </View>

                        {handedTo ? <Notice tone="verified" message={tr.mint.done(handedTo)} /> : null}

                        {group(tr.mint.catalog)}
                        <TextField
                            label={tr.mint.search}
                            value={query}
                            onChangeText={setQuery}
                            placeholder={example(sample?.reference)}
                            autoCapitalize="none"
                            hint={catalog.length ? tr.mint.searchHint(catalog.length) : undefined}
                        />
                        {results.length ? (
                            <View role="list" style={styles.results}>
                                {results.map((entry) => (
                                    <Pressable
                                        key={entry.reference}
                                        accessibilityRole="button"
                                        accessibilityLabel={tr.mint.pick(`${entry.brand} ${entry.name}, ${entry.reference}`)}
                                        onPress={() => pick(entry)}
                                        style={(state) => [styles.result, (state as { hovered?: boolean }).hovered && styles.resultHover, transition('background-color')]}
                                    >
                                        <Text style={[t.body, t.strong]}>{glue(entry.name)}</Text>
                                        <Identity brand={entry.brand} reference={entry.reference} />
                                    </Pressable>
                                ))}
                            </View>
                        ) : clean(query).length >= 2 && catalog.length ? (
                            <Notice tone="info" message={tr.mint.noMatch} />
                        ) : null}
                        {picked ? <Notice tone="info" message={tr.mint.picked} /> : null}

                        {group(tr.mint.piece)}
                        <TextField label={tr.mint.brand} value={form.brand} onChangeText={set('brand')} placeholder={example(sample?.brand)} />
                        <TextField label={tr.mint.model} value={form.model} onChangeText={set('model')} placeholder={example(sample?.model)} />
                        <TextField label={tr.spec.reference} value={form.reference} onChangeText={set('reference')} placeholder={example(sample?.reference)} autoCapitalize="characters" />
                        <TextField label={tr.mint.name} value={form.name} onChangeText={set('name')} placeholder={example(sample?.name)} hint={tr.mint.nameHint} />
                        <TextField label={tr.mint.serial} value={form.serial} onChangeText={set('serial')} autoCapitalize="characters" hint={tr.mint.serialHint} />

                        {group(tr.mint.specs)}
                        <TextField label={tr.spec.movement} value={form.movement} onChangeText={set('movement')} placeholder={example(sample?.movement)} />
                        <TextField label={tr.spec.case} value={form.case} onChangeText={set('case')} placeholder={example(sample?.case)} />
                        <TextField label={tr.spec.dial} value={form.dial} onChangeText={set('dial')} placeholder={example(sample?.dial)} />
                        <TextField label={tr.spec.bracelet} value={form.bracelet} onChangeText={set('bracelet')} placeholder={example(sample?.bracelet)} />
                        <TextField label={tr.mint.photo} value={form.imageUrl} onChangeText={set('imageUrl')} placeholder="https://" autoCapitalize="none" keyboardType="url" />

                        {group(tr.mint.sold)}
                        <TextField label={tr.mint.soldAt} value={form.soldAt} onChangeText={set('soldAt')} placeholder={tr.mint.example('14.03.2021')} hint={tr.mint.soldAtHint} />
                        <TextField label={tr.mint.warrantyUntil} value={form.warrantyUntil} onChangeText={set('warrantyUntil')} placeholder={tr.mint.example('14.03.2026')} hint={tr.mint.warrantyUntilHint} />

                        {group(tr.mint.handover)}
                        <TextField label={tr.mint.owner} value={form.ownerEmail} onChangeText={set('ownerEmail')} autoCapitalize="none" keyboardType="email-address" hint={tr.mint.ownerHint} />
                        {error ? <Notice message={error} /> : null}
                        <Button label={tr.mint.submit} loading={loading} onPress={submit} />
                    </View>

                    {/* Le passeport se grave à mesure qu'on remplit la fiche, et le mur prend la couleur et le guillochage du cadran.
                        La minuterie reste muette jusqu'à la signature. */}
                    {wide ? (
                        <View aria-hidden onLayout={(e) => setRoom(Math.round(e.nativeEvent.layout.width))} style={[styles.preview, { height: tall }]}>
                            {room ? (
                                <Vitrine
                                    photo={null} turned label={tr.mint.preview} width={room} height={tall} world={worldOf(form)} tile={tileOf(form)}
                                    passport={{ state: 'waiting', house: clean(form.brand), reference: clean(form.reference), name: clean(form.name), label: tr.mint.preview }}
                                />
                            ) : null}
                        </View>
                    ) : null}
                </Container>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    layout: { gap: space.xxl, paddingTop: space.lg, alignItems: 'flex-start' },
    form: { flex: 1, width: '100%', maxWidth: 520, gap: space.lg },
    group: { paddingTop: space.lg, borderTopWidth: 1, borderColor: color.hairline },
    results: { backgroundColor: color.card, borderRadius: 2 },
    result: { gap: 2, paddingVertical: 10, paddingHorizontal: space.md, minHeight: 44 },
    resultHover: { backgroundColor: color.hover },
    preview: { flex: 1, ...web({ position: 'sticky', top: 24 }) },
});
