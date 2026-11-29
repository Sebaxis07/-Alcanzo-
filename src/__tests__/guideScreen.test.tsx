import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GuideScreen } from '../screens/GuideScreen';
import type { CityData, Journey, ShapesData } from '../../motor/src/types';
import type { TripRewardSummary } from '../types/gamification';

const sampleCityData: CityData = {
  stops: [
    ['S1', 'Pedro Aguirre Cerda esq. Parque Juan Lopez', -23.600, -70.400],
    ['S2', 'Paradero 2', -23.595, -70.400],
    ['S3', 'Paradero 3', -23.590, -70.400],
    ['S4', 'Paradero 4', -23.585, -70.400],
    ['S5', 'Sede Antofagasta', -23.580, -70.400],
  ],
  patterns: [],
  profiles: [],
  footpaths: [],
  routes: {
    R102: { name: '102', color: '#1D4ED8', headsigns: ['Norte'] },
  },
  validity: { from: '2025-01-01', to: '2025-12-31' },
};

const sampleShapes: ShapesData = {
  SH1: [
    [-23.600, -70.400],
    [-23.590, -70.400],
    [-23.580, -70.400],
  ],
};

const sampleJourney: Journey = {
  label: 'fastest',
  leaveAt: 18 * 3600,
  arriveAt: 18 * 3600 + 19 * 60,
  transfers: 0,
  walkSeconds: 480,
  fare: 210,
  source: 'reference',
  legs: [
    {
      kind: 'walk',
      from: { lat: -23.604, lon: -70.400 },
      to: { lat: -23.600, lon: -70.400 },
      seconds: 420,
      meters: 560,
    },
    {
      kind: 'bus',
      route: '102',
      routeId: 'R102',
      routeColor: '#1D4ED8',
      headsign: 'Norte',
      tripId: 'T1',
      shapeId: 'SH1',
      boardStop: 'S1',
      boardStopName: 'Pedro Aguirre Cerda esq. Parque Juan Lopez',
      alightStop: 'S5',
      alightStopName: 'Sede Antofagasta',
      departure: 18 * 3600 + 13 * 60,
      arrival: 18 * 3600 + 18 * 60,
      stops: ['S1', 'S2', 'S3', 'S4', 'S5'],
    },
    {
      kind: 'walk',
      from: { lat: -23.580, lon: -70.400 },
      to: { lat: -23.579, lon: -70.400 },
      seconds: 60,
      meters: 80,
    },
  ],
};

const mockReward: TripRewardSummary = {
  baseXp: 50,
  bonuses: [{ label: 'Viaje puntual', xp: 20 }],
  streakMultiplier: 1,
  totalXp: 70,
  previousLevel: 2,
  newLevel: 2,
  leveledUp: false,
  newRank: 'Viajero Frecuente',
  newLines: ['102'],
  newlyCompletedMissions: [],
};

describe('GuideScreen', () => {
  it('muestra paso actual, chips de caminata, micro siguiente y acciones contextuales sin Terminar duplicado', () => {
    const onFinish = vi.fn();
    const onRecalculate = vi.fn();
    const onTripArrived = vi.fn(() => mockReward);

    render(
      <GuideScreen
        journey={sampleJourney}
        cityData={sampleCityData}
        shapes={sampleShapes}
        referenceNotice="Horario de referencia 2025: confirma en el paradero"
        isOnline={false}
        hasAccount={false}
        onTripArrived={onTripArrived}
        onOpenProfile={vi.fn()}
        onRecalculate={onRecalculate}
        onFinish={onFinish}
      />
    );

    // Fase inicial: walk_to_stop
    expect(screen.getByText(/Paso 1\/3/i)).toBeInTheDocument();
    expect(
      screen.getByText('Pedro Aguirre Cerda esq. Parque Juan Lopez')
    ).toBeInTheDocument();
    expect(screen.getByText(/560 m/i)).toBeInTheDocument();
    expect(screen.getByText(/Micro 102/i)).toBeInTheDocument();

    // No existe botón "Terminar" duplicado abajo; solo botón de salida en header
    expect(screen.queryByRole('button', { name: /^Terminar$/i })).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Terminar guía y volver/i })
    ).toBeInTheDocument();

    // En walk_to_stop se muestra "No pasó la micro" y "Recalcular ruta"
    expect(
      screen.getByRole('button', { name: /No pasó la micro/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Recalcular ruta/i })
    ).toBeInTheDocument();

    // Desplegable de recorrido completo
    fireEvent.click(screen.getByRole('button', { name: /Pasos/i }));
    expect(screen.getByText(/Bajar en Sede Antofagasta/i)).toBeInTheDocument();
  });

  it('recorre todas las fases manualmente y oculta "No pasó la micro" al estar a bordo', () => {
    const onTripArrived = vi.fn(() => mockReward);

    render(
      <GuideScreen
        journey={sampleJourney}
        cityData={sampleCityData}
        shapes={sampleShapes}
        referenceNotice="Horario de referencia 2025"
        isOnline={false}
        hasAccount={true}
        onTripArrived={onTripArrived}
        onOpenProfile={vi.fn()}
        onRecalculate={vi.fn()}
        onFinish={vi.fn()}
      />
    );

    // walk_to_stop -> waiting
    fireEvent.click(screen.getByRole('button', { name: /Ya llegué al paradero/i }));
    expect(screen.getByText(/Esperando la micro/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /No pasó la micro/i })
    ).toBeInTheDocument();

    // waiting -> on_board
    fireEvent.click(screen.getByRole('button', { name: /Ya me subí/i }));
    expect(screen.getByText(/A bordo · Línea 102/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /No pasó la micro/i })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Recalcular ruta/i })
    ).toBeInTheDocument();

    // on_board -> prepare_alight
    fireEvent.click(screen.getByRole('button', { name: /Ya estoy por bajar/i }));
    expect(screen.getByText(/¡Prepárate para bajar!/i)).toBeInTheDocument();

    // prepare_alight -> walking
    fireEvent.click(screen.getByRole('button', { name: /Ya me bajé/i }));
    expect(screen.getByText(/Último tramo a pie/i)).toBeInTheDocument();

    // walking -> arrived
    fireEvent.click(screen.getByRole('button', { name: /Marcar llegada/i }));
    expect(screen.getByText(/¡Llegaste!/i)).toBeInTheDocument();
    expect(screen.getByText(/\+70 XP/i)).toBeInTheDocument();
    expect(onTripArrived).toHaveBeenCalledTimes(1);
  });
});
