import { Chat } from "./chat";
import type { SerializedGame } from "./game";
import { Game, GamePhase, Hand } from "./game";
import type { SerializedPlayer } from "./player";
import { Player, PlayerStatus } from "./player";

export enum RoomStatus {
	LOBBY = "lobby",
	PLAYING = "playing",
}

export const MAX_ROOM_PLAYERS = 4;

export interface RoomListing {
	code: string;
	numPlayers: number;
}

export interface SerializedRoom {
	code: string;
	status: RoomStatus;
	game: SerializedGame;
	chat: string;
	players: Record<string, SerializedPlayer>;
}

export class Room {
	code: string;
	players: Map<string, Player>;
	status: RoomStatus;
	game: Game;
	chat: Chat;
	private nextBiddingStarterId: string | undefined = undefined;

	constructor(code: string) {
		this.code = code;
		this.players = new Map();
		this.status = RoomStatus.LOBBY;
		this.game = new Game();
		this.chat = new Chat();
	}

	serialize(viewerId?: string): SerializedRoom {
		const serializedPlayers: Record<string, SerializedPlayer> = {};
		for (const [id, player] of this.players.entries())
			serializedPlayers[id] = player.serialize(viewerId);

		return {
			code: this.code,
			status: this.status,
			game: this.game.serialize(viewerId),
			chat: this.chat.serialize(),
			players: serializedPlayers,
		};
	}

	static deserialize(data: SerializedRoom): Room {
		const room = new Room(data.code);
		room.status = data.status;
		room.game = Game.deserialize(data.game);
		room.chat = Chat.deserialize(data.chat);

		const playersData = data.players;
		for (const [id, playerData] of Object.entries(playersData))
			room.players.set(id, Player.deserialize(playerData));

		return room;
	}

	getRoomListing(): RoomListing {
		return {
			code: this.code,
			numPlayers: this.players.size,
		};
	}

	addPlayer(player: Player): void {
		this.players.set(player.id, player);
	}

	removePlayer(id: string): void {
		this.players.delete(id);
	}

	getPlayer(id: string): Player | undefined {
		return this.players.get(id);
	}

	getHost(): Player | undefined {
		return this.players.values().next().value;
	}

	isHost(id: string): boolean {
		return this.getHost()?.id === id;
	}

	allPlayersDisconnected(): boolean {
		if (this.players.size === 0) return true;
		for (const player of this.players.values())
			if (player.status !== PlayerStatus.DISCONNECTED) return false;

		return true;
	}

	tryStartRoom(): boolean {
		if (this.status !== RoomStatus.LOBBY) return false;
		if (this.players.size < 3 || this.players.size > MAX_ROOM_PLAYERS)
			return false;

		const players = [...this.players.values()];
		const biddingStartIndex =
			findGamePlayerIndex(players, this.nextBiddingStarterId) ?? 0;

		this.status = RoomStatus.PLAYING;
		this.game.startGame(players, biddingStartIndex);
		this.nextBiddingStarterId =
			players[(biddingStartIndex + 1) % players.length]?.id;

		return true;
	}

	endRoom(): void {
		this.status = RoomStatus.LOBBY;
		this.game.phase = GamePhase.FINISHED;
		const landlordId = this.game.landlord?.id;
		const currentPlayerId = this.game.current?.id;
		const lastPlayPlayerId = this.game.lastPlay
			? this.game.players[this.game.lastPlay.playerIndex]?.id
			: undefined;

		for (const player of [...this.players.values()]) {
			if (player.status === PlayerStatus.DISCONNECTED) {
				this.removePlayer(player.id);
			} else {
				player.status = PlayerStatus.NOT_READY;
				player.hand = new Hand([]);
				player.handCount = 0;
				player.index = undefined; // Clear game position
			}
		}

		const remainingPlayerIds = new Set(this.players.keys());
		this.game.players = this.game.players.filter((player) =>
			remainingPlayerIds.has(player.id),
		);
		for (const [index, player] of this.game.players.entries())
			player.index = index;

		this.game.landlordIndex = findGamePlayerIndex(
			this.game.players,
			landlordId,
		);
		this.game.currentIndex =
			findGamePlayerIndex(this.game.players, currentPlayerId) ?? 0;
		if (this.game.lastPlay) {
			const playerIndex = findGamePlayerIndex(
				this.game.players,
				lastPlayPlayerId,
			);
			if (playerIndex === undefined) this.game.lastPlay = undefined;
			else this.game.lastPlay.playerIndex = playerIndex;
		}
	}
}

function findGamePlayerIndex(
	players: Player[],
	playerId: string | undefined,
): number | undefined {
	if (!playerId) return undefined;
	const index = players.findIndex((player) => player.id === playerId);
	return index === -1 ? undefined : index;
}
