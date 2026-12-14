'use client';
// The crisis home: each role lands on its own page.
import { useCrisis } from './CrisisContext';
import CommandPage from '../../components/command/CommandPage';
import BackroomHome from '../../components/command/BackroomHome';
import DelegateHome from '../../components/delegate/DelegateHome';
import ChairHome from '../../components/chair/ChairHome';
import PressRedirect from '../../components/news/PressRedirect';

export default function CrisisHomePage() {
  const { role } = useCrisis();
  if (role === 'director' || role === 'assistant_director' || role === 'organiser') return <CommandPage />;
  if (role === 'backroomer') return <BackroomHome />;
  if (role === 'chair') return <ChairHome />;
  if (role === 'press') return <PressRedirect />;
  return <DelegateHome />;
}
