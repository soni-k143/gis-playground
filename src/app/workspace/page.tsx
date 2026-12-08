import WorkspaceShell from "@/src/components/workspace/WorkspaceShell";

export const metadata = {
  title: "Tactical GIS Workspace · GIS Playground",
  description: "Unified 3D & 2D GIS workspace with layers, terrain, visibility, tactical symbols, and navigation tools.",
};

export default function WorkspacePage() {
  return <WorkspaceShell />;
}
