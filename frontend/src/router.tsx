import { createHashRouter } from "react-router";
import { AppLayout } from "./components/AppLayout";
import { RouteError } from "./components/RouteError";
import { ChordsPage } from "./features/chords/ChordsPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { SongsPage } from "./features/songs/SongsPage";
import { TabEditorPage } from "./features/tabs/TabEditorPage";
import { TabsPage } from "./features/tabs/TabsPage";
import { WorkspaceProvider } from "./features/workspace/WorkspaceProvider";

export const router = createHashRouter([
  {
    path: "/",
    element: (
      <WorkspaceProvider>
        <AppLayout />
      </WorkspaceProvider>
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, element: <SongsPage /> },
      { path: "acordes", element: <ChordsPage /> },
      { path: "tabs", element: <TabsPage /> },
      { path: "tabs/:id", element: <TabEditorPage /> },
      { path: "configuracoes", element: <SettingsPage /> },
      // Aba de site: o conteúdo é o SiteFrames do AppLayout, fora do Outlet.
      { path: "aba", element: null },
    ],
  },
]);
