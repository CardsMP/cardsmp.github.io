import { cardToString, type Card } from "@shared/card";
import { getAssetPath } from "./app-paths";
import { getLocalGamePlayer } from "./game-ui-local-player";
import { getCardKey, selectedCardKeys } from "./game-ui-state";
import { getCardImagePath, preloadCardImages } from "./game-ui-utils";
import { gs } from "./session";

const OPPONENT_CARD_BACK_PATH = getAssetPath("cards/back.png");

export function applyCardRowLayout(
	container: HTMLElement,
	totalCards: number,
	overlapVar?: string,
): void {
	const cardWidth = getCardLayoutWidth(container);
	const preferredGap = getCardLayoutGap(container);
	const availableWidth =
		container.clientWidth || container.getBoundingClientRect().width;
	const gapCount = Math.max(0, totalCards - 1);
	const cardWidthTotal = totalCards * cardWidth;
	const preferredWidth = cardWidthTotal + gapCount * preferredGap;

	if (totalCards <= 0 || availableWidth <= 0) {
		container.dataset.layoutMode = "gap";
		if (overlapVar) {
			container.style.setProperty(overlapVar, "0px");
		} else {
			applyInlineCardOverlap(container, 0);
		}
		container.style.gap = `${preferredGap}px`;
		container.style.justifyContent = "center";
		return;
	}

	if (gapCount > 0 && cardWidthTotal > availableWidth) {
		const overlap =
			Math.min(
				cardWidth - 1,
				(cardWidthTotal - availableWidth) / gapCount,
			) || 0;
		container.dataset.layoutMode = "overlap";
		if (overlapVar) {
			container.style.setProperty(overlapVar, `${overlap}px`);
		} else {
			applyInlineCardOverlap(container, overlap);
		}
		container.style.gap = "0px";
	} else {
		const gap =
			gapCount > 0
				? Math.min(
						preferredGap,
						(availableWidth - cardWidthTotal) / gapCount,
					)
				: preferredGap;

		container.dataset.layoutMode =
			gapCount > 0 && preferredWidth > availableWidth ? "fit-gap" : "gap";
		if (overlapVar) {
			container.style.setProperty(overlapVar, "0px");
		} else {
			applyInlineCardOverlap(container, 0);
		}
		container.style.gap = `${Math.max(0, gap)}px`;
	}

	container.style.justifyContent = "center";
}

function getCardLayoutWidth(container: HTMLElement): number {
	for (const child of [...container.children]) {
		if (!(child instanceof HTMLElement)) continue;

		const measuredWidth = child.getBoundingClientRect().width;
		if (Number.isFinite(measuredWidth) && measuredWidth > 0)
			return measuredWidth;

		const computedWidth = Number.parseFloat(getComputedStyle(child).width);
		if (Number.isFinite(computedWidth) && computedWidth > 0)
			return computedWidth;
	}

	const parsedCardWidth = Number.parseFloat(
		getComputedStyle(container).getPropertyValue("--card-width"),
	);
	return Math.max(
		1,
		Number.isFinite(parsedCardWidth) ? parsedCardWidth : 102,
	);
}

function getCardLayoutGap(container: HTMLElement): number {
	const styles = getComputedStyle(container);
	const computedGap = Number.parseFloat(styles.columnGap || styles.gap);
	if (Number.isFinite(computedGap)) return Math.max(0, computedGap);

	const parsedGap = Number.parseFloat(styles.getPropertyValue("--card-gap"));
	return Math.max(0, Number.isFinite(parsedGap) ? parsedGap : 8);
}

function applyInlineCardOverlap(container: HTMLElement, overlap: number): void {
	for (const [index, child] of [...container.children].entries()) {
		if (!(child instanceof HTMLElement)) continue;
		child.style.marginLeft =
			index > 0 && overlap > 0 ? `${overlap * -1}px` : "0px";
	}
}

export function refreshCardLayouts(): void {
	const handArea = document.querySelector(
		"#card-hand-area",
	) as HTMLElement | null;
	if (handArea) applyCardRowLayout(handArea, handArea.childElementCount);

	for (const opponentHand of document.querySelectorAll<HTMLElement>(
		".opponent-hand",
	)) {
		applyCardRowLayout(opponentHand, opponentHand.childElementCount);
	}

	for (const tableCards of document.querySelectorAll<HTMLElement>(
		".table-played-cards",
	)) {
		applyCardRowLayout(
			tableCards,
			tableCards.childElementCount,
			"--table-overlap",
		);
	}
}

export function getOwnHandArea(): HTMLElement {
	const existing = document.querySelector("#card-hand-area");
	if (existing instanceof HTMLElement) return existing;

	const hand = document.createElement("div");
	hand.id = "card-hand-area";
	return hand;
}

export function createOpponentHand(
	cardCount: number,
	ownerId?: string,
): HTMLElement {
	const hand = document.createElement("div");
	hand.className = "opponent-hand";
	hand.setAttribute("aria-label", `${cardCount} face-down cards`);
	if (ownerId) hand.dataset.cardOwnerId = ownerId;

	for (let index = 0; index < cardCount; index++) {
		const card = document.createElement("div");
		card.className = "hand-card";
		if (ownerId) {
			card.dataset.cardOwnerId = ownerId;
			card.dataset.cardIndex = String(index);
			card.dataset.cardMotionKey = `${ownerId}:back:${index}`;
		}

		const img = document.createElement("img");
		img.className = "hand-card-face";
		img.src = OPPONENT_CARD_BACK_PATH;
		img.alt = "";
		img.draggable = false;

		card.append(img);
		hand.append(card);
	}

	return hand;
}

export function preloadVisibleCardImages(): void {
	if (!gs.room?.game) return;

	const myPlayer = getLocalGamePlayer();
	const cards = myPlayer ? [...myPlayer.hand.cards] : [];
	if (gs.room.game.lastPlay?.cards?.length) {
		cards.push(...gs.room.game.lastPlay.cards);
	}

	preloadCardImages(cards);
}

export function renderCardHand(onSelectionChanged?: () => void): void {
	const handArea = document.querySelector("#card-hand-area") as HTMLElement;
	if (!handArea) return;
	handArea.innerHTML = "";

	const game = gs.room?.game;
	if (!game?.players) return;

	const myPlayer = getLocalGamePlayer();
	if (!myPlayer) return;

	const currentKeys = new Set(
		myPlayer.hand.cards.map((card) => getCardKey(card)),
	);
	for (const key of [...selectedCardKeys]) {
		if (!currentKeys.has(key)) selectedCardKeys.delete(key);
	}

	const selectionGesture = createCardSelectionGesture(
		handArea,
		onSelectionChanged,
	);

	for (const card of myPlayer.hand.cards) {
		const el = document.createElement("div");
		const cardKey = getCardKey(card);
		el.className = "hand-card";
		el.setAttribute("aria-label", cardToString(card));
		el.dataset.cardKey = cardKey;
		el.dataset.cardOwnerId = gs.player.id;
		el.dataset.cardMotionKey = `${gs.player.id}:${cardKey}`;

		if (selectedCardKeys.has(cardKey)) el.classList.add("selected");

		const img = document.createElement("img");
		img.className = "hand-card-face";
		img.src = getCardImagePath(card);
		img.alt = cardToString(card);
		img.draggable = false;
		el.append(img);

		el.addEventListener("pointerdown", selectionGesture.start);

		el.style.zIndex = "1";
		handArea.append(el);
	}

	applyCardRowLayout(handArea, handArea.childElementCount);
}

type CardSelectionGesture = {
	start: (event: PointerEvent) => void;
};

function createCardSelectionGesture(
	handArea: HTMLElement,
	onSelectionChanged?: () => void,
): CardSelectionGesture {
	let activePointerId: number | undefined;
	let selectDuringGesture = true;
	let changedDuringGesture = false;
	let lastClientX = 0;
	let lastClientY = 0;
	const visitedCardKeys = new Set<string>();

	function start(event: PointerEvent): void {
		if (event.button !== 0 || activePointerId !== undefined) return;

		const card = getGestureCard(event.target);
		if (!card) return;

		const cardKey = card.dataset.cardKey;
		if (!cardKey) return;

		activePointerId = event.pointerId;
		selectDuringGesture = !selectedCardKeys.has(cardKey);
		changedDuringGesture = false;
		lastClientX = event.clientX;
		lastClientY = event.clientY;
		visitedCardKeys.clear();

		handArea.setPointerCapture(event.pointerId);
		event.preventDefault();

		applyGestureCard(card);
		handArea.addEventListener("pointermove", move);
		handArea.addEventListener("pointerup", stop);
		handArea.addEventListener("pointercancel", stop);
	}

	function move(event: PointerEvent): void {
		if (event.pointerId !== activePointerId) return;

		for (const card of getCardsAlongPointerPath(
			handArea,
			lastClientX,
			lastClientY,
			event.clientX,
			event.clientY,
		)) {
			applyGestureCard(card);
		}

		lastClientX = event.clientX;
		lastClientY = event.clientY;
	}

	function stop(event: PointerEvent): void {
		if (event.pointerId !== activePointerId) return;

		if (handArea.hasPointerCapture(event.pointerId)) {
			handArea.releasePointerCapture(event.pointerId);
		}

		handArea.removeEventListener("pointermove", move);
		handArea.removeEventListener("pointerup", stop);
		handArea.removeEventListener("pointercancel", stop);
		activePointerId = undefined;

		if (changedDuringGesture) onSelectionChanged?.();
	}

	function applyGestureCard(card: HTMLElement): void {
		const cardKey = card.dataset.cardKey;
		if (!cardKey || visitedCardKeys.has(cardKey)) return;

		visitedCardKeys.add(cardKey);

		const isSelected = selectedCardKeys.has(cardKey);
		if (selectDuringGesture === isSelected) return;

		if (selectDuringGesture) {
			selectedCardKeys.add(cardKey);
			card.classList.add("selected");
		} else {
			selectedCardKeys.delete(cardKey);
			card.classList.remove("selected");
		}
		changedDuringGesture = true;
	}

	return { start };
}

function getGestureCard(target: EventTarget | null): HTMLElement | undefined {
	if (!(target instanceof Element)) return;
	const card = target.closest<HTMLElement>(".hand-card[data-card-key]");
	return card ?? undefined;
}

function getCardAtPoint(
	handArea: HTMLElement,
	clientX: number,
	clientY: number,
): HTMLElement | undefined {
	for (const element of document.elementsFromPoint(clientX, clientY)) {
		const card = getGestureCard(element);
		if (card && handArea.contains(card)) return card;
	}
}

function getCardsAlongPointerPath(
	handArea: HTMLElement,
	startX: number,
	startY: number,
	endX: number,
	endY: number,
): HTMLElement[] {
	const cards: HTMLElement[] = [];
	const seen = new Set<HTMLElement>();
	const distance = Math.hypot(endX - startX, endY - startY);
	const step = getPointerPathSampleStep(handArea);
	const sampleCount = Math.max(1, Math.ceil(distance / step));

	for (let index = 0; index <= sampleCount; index++) {
		const progress = index / sampleCount;
		const card = getCardAtPoint(
			handArea,
			startX + (endX - startX) * progress,
			startY + (endY - startY) * progress,
		);
		if (!card || seen.has(card)) continue;

		seen.add(card);
		cards.push(card);
	}

	return cards;
}

function getPointerPathSampleStep(handArea: HTMLElement): number {
	const cardRects = [...handArea.querySelectorAll<HTMLElement>(".hand-card")]
		.map((card) => card.getBoundingClientRect())
		.filter((rect) => rect.width > 0 && rect.height > 0);

	const sampleEdges = cardRects.map((rect) => Math.min(rect.width, rect.height));
	for (let index = 1; index < cardRects.length; index++) {
		const previous = cardRects[index - 1];
		const current = cardRects[index];
		const centerDistance = Math.hypot(
			current.left + current.width / 2 - (previous.left + previous.width / 2),
			current.top + current.height / 2 - (previous.top + previous.height / 2),
		);
		if (centerDistance > 0) sampleEdges.push(centerDistance);
	}

	const sampleEdge = Math.min(...sampleEdges);
	if (Number.isFinite(sampleEdge) && sampleEdge > 0) return sampleEdge / 3;

	const handRect = handArea.getBoundingClientRect();
	const fallbackEdge = Math.min(handRect.width, handRect.height);
	return Number.isFinite(fallbackEdge) && fallbackEdge > 0 ? fallbackEdge : 1;
}

export function createTableCardImage(
	card: Card,
	index?: number,
): HTMLImageElement {
	const img = document.createElement("img");
	img.className = "table-card-img";
	img.src = getCardImagePath(card);
	img.alt = cardToString(card);
	img.draggable = false;
	img.dataset.cardKey = getCardKey(card);
	if (index !== undefined) img.dataset.cardIndex = String(index);
	return img;
}
