import type { ChatMessage } from "@shared/chat";
import { cardToString, JOKER_RANK, TWO_RANK, type Card } from "@shared/card";
import { getCardKey } from "./game-ui-state";
import { getSmallCardImagePath } from "./game-ui-utils";
import { gs } from "./session";

type RenderableChatMessage = ChatMessage & {
	cards?: Card[];
};

export function initChatControls(): void {
	const chatInput = document.querySelector("#chat-input") as HTMLInputElement;
	chatInput?.addEventListener("keydown", (e: Event) => {
		const ke = e as KeyboardEvent;
		e.stopPropagation();
		if (ke.key === "Enter") {
			ke.preventDefault();
			sendChatMessage(chatInput);
		}
	});
}

export function updateUIAllChat(): void {
	const panel = document.querySelector("#chat-messages");
	if (!panel) return;

	panel.innerHTML = "";
	for (const group of groupChatMessages(
		gs.room.chat.messages.map(hydrateGameMessage),
	))
		panel.append(createChatGroupElement(group));
	panel.scrollTop = panel.scrollHeight;
}

export function updateUIPushChat(message: RenderableChatMessage): void {
	const panel = document.querySelector("#chat-messages");
	if (!panel) return;

	const renderableMessage = hydrateGameMessage(message);
	const lastGroup = panel.lastElementChild as HTMLElement | null;
	if (
		lastGroup?.dataset.senderId === renderableMessage.id &&
		!isCardMessage(renderableMessage) &&
		lastGroup.dataset.hasCards !== "true"
	) {
		appendChatMessageToGroup(lastGroup, renderableMessage);
		panel.scrollTop = panel.scrollHeight;
		return;
	}

	panel.append(createChatGroupElement([renderableMessage]));
	panel.scrollTop = panel.scrollHeight;
}

export function sendChatMessage(sourceInput?: HTMLInputElement): void {
	const input =
		sourceInput ??
		(document.querySelector("#chat-input") as HTMLInputElement);

	const message = input?.value?.trim();
	if (message && message.length > 0) {
		gs.socket.emit("send-chat", message);
		if (input) input.value = "";
	}
}

function groupChatMessages(
	messages: RenderableChatMessage[],
): RenderableChatMessage[][] {
	const groups: RenderableChatMessage[][] = [];
	for (const message of messages) {
		const previousGroup = groups[groups.length - 1];
		const previousMessage = previousGroup?.[previousGroup.length - 1];
		if (
			previousMessage?.id === message.id &&
			!isCardMessage(previousMessage) &&
			!isCardMessage(message)
		) {
			previousGroup.push(message);
		} else {
			groups.push([message]);
		}
	}
	return groups;
}

function createChatGroupElement(
	messages: RenderableChatMessage[],
): HTMLDivElement {
	const firstMessage = messages[0];
	const group = document.createElement("div");
	group.className =
		`chat-message ${firstMessage.id === gs.player.id ? "own" : ""} ${firstMessage.id === "server" ? "server" : ""}`.trim();
	group.dataset.senderId = firstMessage.id;
	group.dataset.hasCards = String(messages.some(isCardMessage));
	if (firstMessage.id !== "server") {
		const appearance = getPlayerPlaqueAppearance(firstMessage.id);
		group.style.backgroundColor = appearance.color;
		group.style.opacity = appearance.opacity;
	}

	const sender = document.createElement("div");
	sender.className = "chat-sender";
	sender.textContent = getChatSenderName(firstMessage.id);
	if (sender.textContent) group.append(sender);

	const body = document.createElement("div");
	body.className = "chat-message-body";
	for (const message of messages) {
		body.append(createChatMessageLine(message));
	}

	group.append(body);
	return group;
}

function appendChatMessageToGroup(
	group: HTMLElement,
	message: RenderableChatMessage,
): void {
	const body = group.querySelector(".chat-message-body");
	if (!body) return;

	body.append(createChatMessageLine(message));
}

function getChatSenderName(id: string): string {
	if (id === gs.player.id)
		return gs.room.players.get(id)?.name ?? gs.player.name ?? "Unknown";
	if (id === "server") return "";
	return gs.room.players.get(id)?.name ?? "Unknown";
}

function getPlayerPlaqueAppearance(playerID: string): {
	color: string;
	opacity: string;
} {
	const plaque = [...document.querySelectorAll<HTMLElement>(".player-item")].find(
		(item) => item.dataset.playerId === playerID,
	);

	if (!plaque) return { color: "rgba(39, 44, 57, 0.76)", opacity: "1" };

	const style = getComputedStyle(plaque);
	return {
		color: style.backgroundColor,
		opacity: style.opacity || "1",
	};
}

function createChatMessageLine(message: RenderableChatMessage): HTMLElement {
	if (isCardMessage(message)) return createCardMessageLine(message);

	const line = document.createElement("div");
	line.className = "chat-text";
	line.textContent = message.message;
	return line;
}

function createCardMessageLine(message: RenderableChatMessage): HTMLElement {
	const wrapper = document.createElement("div");
	wrapper.className = "chat-card-message";

	const cardList = document.createElement("div");
	cardList.className = "chat-card-list";
	for (const card of message.cards ?? []) {
		const img = document.createElement("img");
		img.className = "chat-card-img";
		img.src = getSmallCardImagePath(card);
		img.alt = cardToString(card);
		img.title = cardToString(card);
		img.dataset.cardKey = getCardKey(card);
		img.draggable = false;
		cardList.append(img);
	}
	wrapper.append(cardList);

	return wrapper;
}

function hydrateGameMessage(message: RenderableChatMessage): RenderableChatMessage {
	if (isCardMessage(message) || message.id !== "server") return message;

	const bottomCards = parseBottomCardsMessage(message.message);
	if (bottomCards) {
		return {
			...message,
			cards: bottomCards,
			message: "",
		};
	}

	return message;
}

function isCardMessage(message: RenderableChatMessage): boolean {
	return Array.isArray(message.cards) && message.cards.length > 0;
}

function parseBottomCardsMessage(message: string): Card[] | undefined {
	const match = /^Bottom Cards:\s*(.+)\.$/.exec(message);
	if (!match || match[1] === "none") return;

	const cards = match[1]
		.split(",")
		.map((token) => parseCardToken(token.trim()));
	if (cards.some((card) => !card)) return;

	return cards as Card[];
}

function parseCardToken(token: string): Card | undefined {
	if (token === "Red Joker" || token === "Black Joker") {
		return { suit: token, rank: JOKER_RANK };
	}

	const match = /^(.+)([♥♦♣♠])$/.exec(token);
	if (!match) return;

	const rankMap: Record<string, number> = {
		A: 14,
		J: 11,
		Q: 12,
		K: 13,
		"2": TWO_RANK,
	};
	const suitMap: Record<string, Card["suit"]> = {
		"♥": "h",
		"♦": "d",
		"♣": "c",
		"♠": "s",
	};
	const rank = rankMap[match[1]] ?? Number.parseInt(match[1], 10);
	const suit = suitMap[match[2]];
	if (!Number.isFinite(rank) || !suit) return;

	return { suit, rank };
}
