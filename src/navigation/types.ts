export type TabKey = 'home' | 'browse' | 'tools' | 'favorites' | 'settings';

export type TabDefinition = {
  key: TabKey;
  labelKey: 'tab.home' | 'tab.browse' | 'tab.tools' | 'tab.favorites' | 'tab.settings';
  icon: 'home' | 'folder' | 'sparkles' | 'heart' | 'gear';
};
