import { createHashRouter } from "react-router";
import { AppLayout } from "./components/AppLayout";
import { ChordsPage } from "./features/chords/ChordsPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { SongsPage } from "./features/songs/SongsPage";
import { TabsPage } from "./features/tabs/TabsPage";

export const router = createHashRouter([
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <SongsPage /> },
      { path: "acordes", element: <ChordsPage /> },
      { path: "tabs", element: <TabsPage /> },
      { path: "configuracoes", element: <SettingsPage /> },
    ],
  },
]);
