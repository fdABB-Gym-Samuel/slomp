// Shared lobby tab state. RoomHeader renders the Players / Settings / Start
// tabs inside the header band, LobbyPhase renders the matching panel; both
// read and write this one store. `settingsDirty` mirrors SettingsPanel's
// unsaved-changes flag so the Settings tab can show its dot.
export type LobbyTab = 'players' | 'settings' | 'start';

export const lobbyTab = $state<{ active: LobbyTab; settingsDirty: boolean }>({
  active: 'players',
  settingsDirty: false,
});
