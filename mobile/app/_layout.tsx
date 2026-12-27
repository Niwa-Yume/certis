import { Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { color } from '../theme/tokens';
import { paper } from '../components/ui';
import { satin, webCss } from '../theme/web';
import { lang } from '../lib/i18n';

// Injecté ici car `web.output: single` n'utilise pas +html.tsx.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    const style = document.createElement('style');
    style.textContent = webCss;
    document.head.appendChild(style);
    document.documentElement.style.setProperty('--satin', satin());
}

export default function RootLayout() {
    // Web : les polices sont déclarées et préchargées dans public/index.html, sans bloquer le rendu.
    // Natif : chargées ici, avant le premier rendu.
    const [loaded, error] = useFonts(Platform.OS === 'web' ? {} : {
        ArchivoLarge_400: require('../assets/fonts/ArchivoLarge_400.ttf'),
        Archivo_400: require('../assets/fonts/Archivo_400.ttf'),
        Archivo_500: require('../assets/fonts/Archivo_500.ttf'),
        Archivo_600: require('../assets/fonts/Archivo_600.ttf'),
    });
    // Sans les polices, la mise en page saute à leur arrivée : on attend (quelques ms en local).
    // En cas d'échec, on affiche avec les polices système plutôt que rien.
    if (!loaded && !error) return null;

    return (
        <View role="main" style={{ flex: 1 }}>
            <Stack screenOptions={{ headerShown: false, title: 'Certis', contentStyle: paper }} />
        </View>
    );
}
