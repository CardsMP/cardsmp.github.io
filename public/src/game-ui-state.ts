import type { Card } from "@shared/card";

export type PreMoveMode = "play" | "pass";

export const selectedCardKeys: Set<string> = new Set();
let preMoveMode: PreMoveMode | undefined;
let preMoveBet: number | undefined;

export function getCardKey(card: Card): string {
	return card.uid ? `Card:${card.uid}` : `Card:${card.suit}:${card.rank}`;
}

export function getPreMoveMode(): PreMoveMode | undefined {
	return preMoveMode;
}

export function setPreMoveMode(mode: PreMoveMode | undefined): void {
	preMoveMode = mode;
}

export function togglePreMoveMode(mode: PreMoveMode): PreMoveMode | undefined {
	preMoveMode = preMoveMode === mode ? undefined : mode;
	return preMoveMode;
}

export function getPreMoveBet(): number | undefined {
	return preMoveBet;
}

export function setPreMoveBet(bet: number | undefined): void {
	preMoveBet = bet;
}

export function clearPreMoveState(): void {
	preMoveMode = undefined;
	preMoveBet = undefined;
}
