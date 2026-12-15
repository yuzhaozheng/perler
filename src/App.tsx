import { useEffect } from 'react';
import Home from './components/Home';
import Workspace from './components/Workspace';
import Toasts from './components/Toasts';
import { useApp } from './store/app';

export default function App() {
  const screen = useApp((s) => s.screen);
  const restore = useApp((s) => s.restore);

  useEffect(() => {
    restore();
  }, [restore]);

  return (
    <>
      {screen === 'home' ? <Home /> : <Workspace />}
      <Toasts />
    </>
  );
}
