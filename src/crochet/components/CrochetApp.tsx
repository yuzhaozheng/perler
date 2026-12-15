import { lazy, Suspense } from 'react';
import { useCrochet } from '../store/crochet';
import CrochetHome from './CrochetHome';

// 工作台（含 three.js）按需加载，避免影响拼豆首页首屏
const CrochetWorkspace = lazy(() => import('./CrochetWorkspace'));

/** 毛线钩织工作台入口：首页 ↔ 工作台（编辑/跟练） */
export default function CrochetApp() {
  const screen = useCrochet((s) => s.screen);
  if (screen === 'home') return <CrochetHome />;
  return (
    <Suspense fallback={<div className="cr-loading">正在加载钩织工作台…</div>}>
      <CrochetWorkspace />
    </Suspense>
  );
}
