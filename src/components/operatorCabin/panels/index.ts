// Operator-cabin dashboard panels: one file per panel. OperatorCabinUI mounts
// the four CameraPanel feeds and the OperatorStatusPanel; the status panel
// composes the smaller indicators in this folder.
export { CameraPanel, type CameraFeedConfig } from './CameraPanel';
export { OperatorStatusPanel } from './OperatorStatusPanel';
