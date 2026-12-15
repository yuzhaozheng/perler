import { useApp, type Tool } from '../store/app';
import { Icon, type IconName } from './Icon';

const TOOLS: { tool: Tool; icon: IconName; label: string; key?: string; tip: string }[] = [
  { tool: 'pencil', icon: 'brush', label: '铅笔', key: 'B', tip: '铅笔：按住拖动连续绘制' },
  { tool: 'eraser', icon: 'eraser', label: '橡皮', key: 'E', tip: '橡皮：把格子擦成空白' },
  { tool: 'bucket', icon: 'fill', label: '填充', key: 'G', tip: '填充：点一下把相连的同色区域换成当前颜色' },
  { tool: 'picker', icon: 'picker', label: '取色', key: 'I', tip: '取色：点画布上的格子，把它设为当前颜色' },
  { tool: 'line', icon: 'line', label: '直线', key: 'L', tip: '直线：按住拖动画一条直线' },
  { tool: 'rect', icon: 'square', label: '矩形', key: 'R', tip: '矩形：按住拖动画一个空心矩形' },
  { tool: 'select', icon: 'select', label: '选区', key: 'M', tip: '选区：拖拽框选，框内拖动可整体移动；支持复制/剪切/删除' },
  { tool: 'bgpick', icon: 'dropper', label: '去背景', key: '', tip: '去背景：点掉图像里多余的背景色，自动重新生成' },
];

export default function ToolRail() {
  const tool = useApp((s) => s.tool);
  const setTool = useApp((s) => s.setTool);
  return (
    <nav className="tool-rail" aria-label="编辑工具">
      {TOOLS.map((t) => (
        <button
          key={t.tool}
          className={`tool-btn ${tool === t.tool ? 'is-active' : ''} ${t.tool === 'bgpick' ? 'tool-btn-alt' : ''}`}
          onClick={() => setTool(t.tool)}
          title={`${t.tip}${t.key ? `（快捷键 ${t.key}）` : ''}`}
          aria-pressed={tool === t.tool}
        >
          <Icon name={t.icon} size={20} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
