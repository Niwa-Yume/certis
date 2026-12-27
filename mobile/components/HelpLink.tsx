import { useRouter } from 'expo-router';
import { tr } from '../lib/i18n';
import { color } from '../theme/tokens';
import { TextLink } from './ui';

/** La même porte de sortie sur tous les écrans où l'on peut se retrouver bloqué. */
export default function HelpLink() {
    const router = useRouter();
    return <TextLink label={tr.help.link} tone={color.slate} onPress={() => router.push('/help')} style={{ alignSelf: 'flex-start' }} />;
}
