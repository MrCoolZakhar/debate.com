'use client';

// The winner pop-up's second step: the closed game's final board, drawn by the game's own BoardBody
// (munillion_final_board). Loaded only when "See the leaderboard" is pressed, so the game's styles
// never ride in the root layout's bundle.

import { BoardBody } from '@/app/munillion/_game/Leaderboard';
import { MUNILLION_CSS } from '@/app/munillion/_game/styles';

export default function PrizeBoardStep({ game }: { game: number }) {
  return (
    <div className="mn-board-side mn-prize-board">
      <style>{MUNILLION_CSS}</style>
      <style>{'.mn-prize-board{animation:none!important;text-align:left;max-height:min(52dvh,420px)}.mn-prize-board .mn-board-list{max-height:none;flex:1}'}</style>
      <BoardBody signedIn preview={false} playing={false} refreshKey={`final-${game}`} finalGame={game} tall />
    </div>
  );
}
