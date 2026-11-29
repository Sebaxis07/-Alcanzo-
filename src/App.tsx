import { useCallback, useEffect, useState } from 'react';
import type {
  CityConfig,
  CityData,
  Journey,
  ShapesData,
} from '../motor/src/types';
import type {
  AppConfig,
  Campus,
  City,
  HomeLocation,
  NavTab,
  TripDirection,
} from './types/app';
import type {
  ActiveSession,
  PlayerProgress,
  TripRewardSummary,
} from './types/gamification';
import type { UserPreferences } from './types/preferences';
import { getCampusById, getCityById } from './data/campuses';
import { clearConfig, loadConfig, saveConfig } from './services/storage';
import {
  getActiveSession,
  GUEST_OWNER_ID,
  logoutAccount,
} from './services/auth';
import {
  claimMissionReward,
  createEmptyProgress,
  getMissionViews,
  loadProgress,
  recordAppEvent,
  recordCompletedTrip,
  saveProgress,
} from './services/gamification';
import {
  applyThemeToDocument,
  buildBackupPayload,
  clearPreferences,
  loadPreferences,
  requestPersistentStorage,
  restoreBackupPayload,
  savePreferences,
} from './services/preferences';
import {
  loadAntofagastaBundle,
  loadAntofagastaShapes,
} from './services/transitEngine';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { MobileShell } from './components/MobileShell';
import { AppHeader } from './components/AppHeader';
import { BottomNav } from './components/BottomNav';
import { DesktopSidebar } from './components/DesktopSidebar';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { CityScreen } from './screens/CityScreen';
import { CampusScreen } from './screens/CampusScreen';
import { HomeLocationScreen } from './screens/HomeLocationScreen';
import { ConfirmScreen } from './screens/ConfirmScreen';
import { HomeMenuScreen } from './screens/HomeMenuScreen';
import { TripScreen } from './screens/TripScreen';
import { BusesScreen } from './screens/BusesScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import {
  SettingsScreen,
  type BeforeInstallPromptEvent,
} from './screens/SettingsScreen';
import { AboutScreen } from './screens/AboutScreen';
import { GuideScreen } from './screens/GuideScreen';
import { AuthScreen } from './screens/AuthScreen';

type OnboardingStep = 'welcome' | 'city' | 'campus' | 'home' | 'confirm';
type EditFlow =
  | null
  | { type: 'city'; step: 'city' | 'campus'; draftCityId: string }
  | { type: 'home'; step: 'home' | 'confirm'; draftHome: HomeLocation | null };

interface ActiveGuideSession {
  journey: Journey;
  cityData: CityData;
  shapes: ShapesData;
  config: CityConfig;
  direction: TripDirection;
  wasOnTimeTarget: boolean;
}

export function App() {
  const isOnline = useOnlineStatus();

  const [config, setConfig] = useState<AppConfig | null>(() => loadConfig());
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    loadPreferences()
  );
  const [session, setSession] = useState<ActiveSession | null>(() =>
    getActiveSession()
  );
  const [progress, setProgress] = useState<PlayerProgress>(() => {
    const active = getActiveSession();
    return loadProgress(active?.userId ?? GUEST_OWNER_ID);
  });
  const [authModal, setAuthModal] = useState<null | 'login' | 'register'>(null);

  // PWA install prompt & persistent storage status
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(
    null
  );
  const isStandalone =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;

  // Onboarding state (shown only first time)
  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [draftCityId, setDraftCityId] = useState<string | null>(null);
  const [draftCampusId, setDraftCampusId] = useState<string | null>(null);
  const [draftHome, setDraftHome] = useState<HomeLocation | null>(null);

  // Main app navigation
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [profileSubTab, setProfileSubTab] = useState<'pass' | 'ranking'>('pass');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [tripDirection, setTripDirection] = useState<TripDirection>('to-campus');
  const [guideSession, setGuideSession] = useState<ActiveGuideSession | null>(
    null
  );

  // Edit flows triggered from Settings
  const [editFlow, setEditFlow] = useState<EditFlow>(null);

  const ownerId = session?.userId ?? GUEST_OWNER_ID;
  const { claimableCount } = getMissionViews(progress);

  // Apply light/dark/auto theme reactively
  useEffect(() => {
    applyThemeToDocument(preferences.theme);
    if (
      preferences.theme !== 'auto' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDocument('auto');
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [preferences.theme]);

  // Request persistent storage & listen for PWA install prompt
  useEffect(() => {
    void requestPersistentStorage().then(setStoragePersisted);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const persistConfig = (next: AppConfig) => {
    saveConfig(next);
    setConfig(next);
  };

  const handleUpdatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        savePreferences(next);
        return next;
      });
    },
    []
  );

  const updateProgress = useCallback(
    (updater: (prev: PlayerProgress) => PlayerProgress) => {
      setProgress((prev) => {
        const next = updater(prev);
        if (next !== prev) {
          saveProgress(ownerId, next);
        }
        return next;
      });
    },
    [ownerId]
  );

  const handleAuthSuccess = (newSession: ActiveSession) => {
    setSession(newSession);
    setProgress(loadProgress(newSession.userId));
    setAuthModal(null);
  };

  const handleLogout = () => {
    logoutAccount();
    setSession(null);
    setProgress(loadProgress(GUEST_OWNER_ID));
  };

  const handleClaimMission = (missionId: string) => {
    updateProgress((prev) => claimMissionReward(prev, missionId).nextProgress);
  };

  const handleCheckedStops = useCallback(() => {
    updateProgress((prev) => recordAppEvent(prev, 'checked_stops'));
  }, [updateProgress]);

  const handleOfflinePlan = useCallback(() => {
    updateProgress((prev) => recordAppEvent(prev, 'offline_plan'));
  }, [updateProgress]);

  const handleBackupProfile = () => {
    const payload = buildBackupPayload(session, progress, preferences);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alcanzo-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreProfile = (
    fileText: string
  ): { ok: boolean; message: string } => {
    const res = restoreBackupPayload(fileText, ownerId);
    if (!res.ok) {
      return { ok: false, message: res.error };
    }
    if (res.config) setConfig(res.config);
    setPreferences(res.preferences);
    setProgress(res.progress);
    return {
      ok: true,
      message: 'Perfil, preferencias y trayectoria restaurados correctamente.',
    };
  };

  const handleSelectMainTab = (tab: NavTab) => {
    setSettingsOpen(false);
    setAboutOpen(false);
    setActiveTab(tab);
  };

  // --- AUTH SCREEN (Login / Registro) ---
  if (authModal) {
    return (
      <MobileShell isOnline={isOnline} variant="onboarding">
        <AuthScreen
          initialMode={authModal}
          onSuccess={handleAuthSuccess}
          onCancel={() => setAuthModal(null)}
        />
      </MobileShell>
    );
  }

  // --- ONBOARDING FLOW (first launch only) ---
  if (!config) {
    const selectedCity = getCityById(draftCityId);
    const selectedCampus = getCampusById(draftCampusId);

    const handleSelectCity = (city: City) => {
      setDraftCityId(city.id);
      if (draftCityId !== city.id) {
        setDraftCampusId(null);
      }
      setStep('campus');
    };

    const handleConfirmCampus = (campus: Campus) => {
      setDraftCampusId(campus.id);
      setStep('home');
    };

    const handleSelectHome = (home: HomeLocation) => {
      setDraftHome(home);
      setStep('confirm');
    };

    const handleSaveOnboarding = () => {
      if (!selectedCity || !selectedCampus || !draftHome) return;
      persistConfig({
        cityId: selectedCity.id,
        campusId: selectedCampus.id,
        home: draftHome,
        onboardingCompleted: true,
        updatedAt: new Date().toISOString(),
      });
      setActiveTab('home');
    };

    return (
      <MobileShell isOnline={isOnline} variant="onboarding">
        {step === 'welcome' && (
          <WelcomeScreen
            onStart={() => setStep('city')}
            onOpenLogin={() => setAuthModal('login')}
          />
        )}

        {step === 'city' && (
          <CityScreen
            selectedCityId={draftCityId}
            onSelectCity={handleSelectCity}
            onBack={() => setStep('welcome')}
          />
        )}

        {step === 'campus' && selectedCity && (
          <CampusScreen
            city={selectedCity}
            selectedCampusId={draftCampusId}
            onConfirmCampus={handleConfirmCampus}
            onBack={() => setStep('city')}
          />
        )}

        {step === 'home' && selectedCity && (
          <HomeLocationScreen
            city={selectedCity}
            isOnline={isOnline}
            initialHome={draftHome}
            onSelectHome={handleSelectHome}
            onBack={() => setStep('campus')}
          />
        )}

        {step === 'confirm' && selectedCity && selectedCampus && draftHome && (
          <ConfirmScreen
            city={selectedCity}
            campus={selectedCampus}
            home={draftHome}
            isOnline={isOnline}
            onUpdateHome={setDraftHome}
            onSave={handleSaveOnboarding}
            onCorrect={() => setStep('home')}
            onBack={() => setStep('home')}
          />
        )}
      </MobileShell>
    );
  }

  // --- MAIN APP (config saved locally) ---
  const savedCity = getCityById(config.cityId)!;
  const savedCampus = getCampusById(config.campusId)!;

  // Guía paso a paso activa ("Iniciar")
  if (guideSession) {
    const handleTripArrived = (journey: Journey): TripRewardSummary => {
      const { nextProgress, summary } = recordCompletedTrip(progress, {
        journey,
        direction: guideSession.direction,
        wasOnTimeTarget: guideSession.wasOnTimeTarget,
      });
      saveProgress(ownerId, nextProgress);
      setProgress(nextProgress);
      return summary;
    };

    return (
      <MobileShell
        isOnline={isOnline}
        sidebar={
          <DesktopSidebar
            activeTab="trip"
            city={savedCity}
            campus={savedCampus}
            isOnline={isOnline}
            session={session}
            progress={progress}
            claimableCount={claimableCount}
            onSelectTab={(tab) => {
              setGuideSession(null);
              handleSelectMainTab(tab);
            }}
          />
        }
      >
        <GuideScreen
          journey={guideSession.journey}
          cityData={guideSession.cityData}
          shapes={guideSession.shapes}
          referenceNotice={guideSession.config.referenceNotice}
          isOnline={isOnline}
          hasAccount={Boolean(session)}
          keepScreenAwake={preferences.keepScreenAwake}
          soundAlerts={preferences.soundAlerts}
          onTripArrived={handleTripArrived}
          onOpenProfile={() => {
            setGuideSession(null);
            if (!session) {
              setAuthModal('register');
            } else {
              setActiveTab('profile');
            }
          }}
          onRecalculate={() => {
            setGuideSession(null);
            setActiveTab('trip');
          }}
          onFinish={() => setGuideSession(null)}
        />
      </MobileShell>
    );
  }

  // Handle edit flows from Settings (Casa + Sede/Ciudad)
  if (editFlow) {
    if (editFlow.type === 'city') {
      if (editFlow.step === 'city') {
        return (
          <MobileShell isOnline={isOnline} variant="onboarding">
            <CityScreen
              selectedCityId={editFlow.draftCityId}
              isEditMode
              onBack={() => setEditFlow(null)}
              onSelectCity={(city) =>
                setEditFlow({
                  type: 'city',
                  step: 'campus',
                  draftCityId: city.id,
                })
              }
            />
          </MobileShell>
        );
      }

      const nextCity = getCityById(editFlow.draftCityId)!;
      return (
        <MobileShell isOnline={isOnline} variant="onboarding">
          <CampusScreen
            city={nextCity}
            selectedCampusId={
              nextCity.id === config.cityId ? config.campusId : null
            }
            isEditMode
            onBack={() =>
              setEditFlow({
                type: 'city',
                step: 'city',
                draftCityId: editFlow.draftCityId,
              })
            }
            onConfirmCampus={(campus) => {
              persistConfig({
                ...config,
                cityId: nextCity.id,
                campusId: campus.id,
                updatedAt: new Date().toISOString(),
              });
              setEditFlow(null);
            }}
          />
        </MobileShell>
      );
    }

    if (editFlow.type === 'home') {
      if (editFlow.step === 'home') {
        return (
          <MobileShell isOnline={isOnline} variant="onboarding">
            <HomeLocationScreen
              city={savedCity}
              isOnline={isOnline}
              initialHome={editFlow.draftHome ?? config.home}
              isEditMode
              onBack={() => setEditFlow(null)}
              onSelectHome={(home) =>
                setEditFlow({
                  type: 'home',
                  step: 'confirm',
                  draftHome: home,
                })
              }
            />
          </MobileShell>
        );
      }

      const candidateHome = editFlow.draftHome ?? config.home;
      return (
        <MobileShell isOnline={isOnline} variant="onboarding">
          <ConfirmScreen
            city={savedCity}
            campus={savedCampus}
            home={candidateHome}
            isOnline={isOnline}
            isEditMode
            onUpdateHome={(updated) =>
              setEditFlow({
                type: 'home',
                step: 'confirm',
                draftHome: updated,
              })
            }
            onCorrect={() =>
              setEditFlow({
                type: 'home',
                step: 'home',
                draftHome: candidateHome,
              })
            }
            onBack={() =>
              setEditFlow({
                type: 'home',
                step: 'home',
                draftHome: candidateHome,
              })
            }
            onSave={() => {
              persistConfig({
                ...config,
                home: candidateHome,
                updatedAt: new Date().toISOString(),
              });
              setEditFlow(null);
            }}
          />
        </MobileShell>
      );
    }
  }

  const handleStartGuide = async (
    journey: Journey,
    cityConfig: CityConfig,
    meta: { direction: TripDirection; wasOnTimeTarget: boolean }
  ) => {
    const [bundle, shapes] = await Promise.all([
      loadAntofagastaBundle(),
      loadAntofagastaShapes().catch(() => ({} as ShapesData)),
    ]);
    setGuideSession({
      journey,
      cityData: bundle.city,
      shapes,
      config: cityConfig,
      direction: meta.direction,
      wasOnTimeTarget: meta.wasOnTimeTarget,
    });
  };

  const handleResetAll = () => {
    clearConfig();
    clearPreferences();
    logoutAccount();
    try {
      window.localStorage.clear();
    } catch {
      // ignore
    }
    setConfig(null);
    setSession(null);
    setProgress(createEmptyProgress());
    setPreferences(loadPreferences());
    setDraftCityId(null);
    setDraftCampusId(null);
    setDraftHome(null);
    setStep('welcome');
    setActiveTab('home');
    setSettingsOpen(false);
    setAboutOpen(false);
    setGuideSession(null);
    setEditFlow(null);
  };

  const sidebarNode = (
    <DesktopSidebar
      activeTab={activeTab}
      city={savedCity}
      campus={savedCampus}
      isOnline={isOnline}
      session={session}
      progress={progress}
      claimableCount={claimableCount}
      onSelectTab={handleSelectMainTab}
    />
  );

  // Acerca de (pantalla aparte abierta desde Ajustes)
  if (aboutOpen) {
    return (
      <MobileShell isOnline={isOnline} sidebar={sidebarNode}>
        <AboutScreen
          city={savedCity}
          campus={savedCampus}
          isOnline={isOnline}
          onBack={() => setAboutOpen(false)}
        />
      </MobileShell>
    );
  }

  // Ajustes (abierto desde el engranaje en Perfil)
  if (settingsOpen) {
    return (
      <MobileShell isOnline={isOnline} sidebar={sidebarNode}>
        <SettingsScreen
          city={savedCity}
          campus={savedCampus}
          home={config.home}
          preferences={preferences}
          installPrompt={installPrompt}
          isStandalone={isStandalone}
          storagePersisted={storagePersisted}
          onUpdatePreferences={handleUpdatePreferences}
          onEditHome={() =>
            setEditFlow({
              type: 'home',
              step: 'home',
              draftHome: config.home,
            })
          }
          onEditCampusWithCity={() =>
            setEditFlow({
              type: 'city',
              step: 'city',
              draftCityId: config.cityId,
            })
          }
          onBackupProfile={handleBackupProfile}
          onRestoreProfile={handleRestoreProfile}
          onOpenAbout={() => setAboutOpen(true)}
          onResetAll={handleResetAll}
          onBack={() => setSettingsOpen(false)}
        />
      </MobileShell>
    );
  }

  return (
    <MobileShell
      isOnline={isOnline}
      header={
        <AppHeader
          activeTab={activeTab}
          city={savedCity}
          campus={savedCampus}
          isOnline={isOnline}
          session={session}
          progress={progress}
          claimableCount={claimableCount}
          onSelectTab={handleSelectMainTab}
          onOpenAuth={() => setAuthModal('login')}
        />
      }
      sidebar={sidebarNode}
      bottomNav={
        <BottomNav
          activeTab={activeTab}
          claimableCount={claimableCount}
          onSelectTab={handleSelectMainTab}
        />
      }
    >
      {activeTab === 'home' ? (
        <HomeMenuScreen
          city={savedCity}
          campus={savedCampus}
          home={config.home}
          session={session}
          progress={progress}
          preferences={preferences}
          onGoToCampus={() => {
            setTripDirection('to-campus');
            setActiveTab('trip');
          }}
          onReturnHome={() => {
            setTripDirection('to-home');
            setActiveTab('trip');
          }}
          onOpenBuses={() => setActiveTab('buses')}
          onOpenProfile={(sub = 'pass') => {
            setProfileSubTab(sub);
            setActiveTab('profile');
          }}
          onClaimMission={handleClaimMission}
          onStartGuide={(j, cfg, meta) => {
            void handleStartGuide(j, cfg, meta);
          }}
        />
      ) : activeTab === 'trip' ? (
        <TripScreen
          city={savedCity}
          campus={savedCampus}
          home={config.home}
          direction={tripDirection}
          isOnline={isOnline}
          preferences={preferences}
          onUpdatePreferences={handleUpdatePreferences}
          onChangeDirection={setTripDirection}
          onStartGuide={(j, cfg, meta) => {
            void handleStartGuide(j, cfg, meta);
          }}
          onOfflinePlan={handleOfflinePlan}
        />
      ) : activeTab === 'buses' ? (
        <BusesScreen
          city={savedCity}
          campus={savedCampus}
          home={config.home}
          isOnline={isOnline}
          onCheckedStops={handleCheckedStops}
        />
      ) : (
        <ProfileScreen
          key={profileSubTab}
          session={session}
          progress={progress}
          initialSubTab={profileSubTab}
          onClaimMission={handleClaimMission}
          onOpenAuth={(mode) => setAuthModal(mode)}
          onLogout={handleLogout}
          onOpenSettings={() => setSettingsOpen(true)}
          onGoToTrip={() => setActiveTab('trip')}
        />
      )}
    </MobileShell>
  );
}

export default App;
