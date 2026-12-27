// What a metric's menu holds on the developers' page: the Log's own choices, which do nothing here.
import type { MenuItem } from '../Menu';

const nothing = () => {};
export const MENU: readonly MenuItem[] = [
  { icon: 'square-pen', text: 'Edit', onPick: nothing },
  { icon: 'rotate-ccw-clock', text: 'History', onPick: nothing },
  { icon: 'chart-line', text: 'See in Stats', onPick: nothing },
  { icon: 'skip-forward', text: 'Skip', onPick: nothing },
  { icon: 'circle-pause', text: 'Pause…', onPick: nothing },
  { icon: 'archive', text: 'Archive', onPick: nothing },
  { icon: 'trash', text: 'Delete…', danger: true, onPick: nothing },
];
