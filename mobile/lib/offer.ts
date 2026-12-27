import { useEffect, useState } from 'react';
import api from './api';

export type Offer = { nonce: string; expiresAt: number };

/**
 * Un QR affiché, suivi par celui qui le montre : le temps qui reste, et la réponse d'en face, sans
 * recharger. Une erreur réseau garde l'état « en attente ». Une vérification n'attend pas de réponse.
 */
export function useOffer(assetId: string, offer: Offer | null, answered = true) {
    const [left, setLeft] = useState(0);
    const [answer, setAnswer] = useState<'pending' | 'accepted' | 'declined'>('pending');

    useEffect(() => {
        if (!offer) return;
        const tick = () => setLeft(Math.max(0, Math.round((offer.expiresAt - Date.now()) / 1000)));
        tick();
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [offer]);

    useEffect(() => {
        setAnswer('pending');
        if (!answered || !offer) return;
        const poll = () => api.post(`/assets/${assetId}/transfer-offers/status`, { nonce: offer.nonce })
            .then((res) => {
                if (res.data.state !== 'pending') clearInterval(timer);
                if (res.data.state === 'accepted' || res.data.state === 'declined') setAnswer(res.data.state);
            }, () => undefined);
        const timer = setInterval(poll, 2000);
        return () => clearInterval(timer);
    }, [answered, offer, assetId]);

    const time = left >= 60 ? `${Math.floor(left / 60)} min ${String(left % 60).padStart(2, '0')}` : `${left} s`;
    return { left, time, answer };
}
