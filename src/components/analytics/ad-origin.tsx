'use client';
import { useEffect } from 'react';
import { rememberOrigin } from '@/lib/ad-origin';

/** Retient la publicité d'arrivée, même si le visiteur passe par une autre page avant de tester son annonce. */
export function AdOrigin() {
  useEffect(rememberOrigin, []);
  return null;
}
