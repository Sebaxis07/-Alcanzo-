import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import App from '../App';

// Mock Leaflet-based DraggableMap in jsdom tests
vi.mock('../components/DraggableMap', () => ({
  DraggableMap: () => <div data-testid="mock-map">Mapa interactivo</div>,
}));

describe('Flujo completo de configuración inicial y Menú Principal', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('recorre pantallas 1 a 6, preselecciona ciudad de 1 sede, guarda y no repite onboarding', () => {
    const { unmount } = render(<App />);

    // Pantalla 1: Bienvenida
    expect(
      screen.getByText('Compara cómo ir y volver de tu sede')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Comenzar/i }));

    // Pantalla 2: Ciudad (Paso 1 de 3)
    expect(screen.getByText('¿En qué ciudad estudias?')).toBeInTheDocument();
    expect(screen.getAllByText('Micros próximamente').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Arica/i }));

    // Pantalla 3: Sede (Paso 2 de 3) — Arica tiene 1 sede preseleccionada
    expect(screen.getByText('¿Cuál es tu sede?')).toBeInTheDocument();
    expect(screen.getByText('Sede Arica')).toBeInTheDocument();
    const confirmCampusBtn = screen.getByRole('button', { name: /Confirmar sede/i });
    expect(confirmCampusBtn).not.toBeDisabled();
    fireEvent.click(confirmCampusBtn);

    // Pantalla 4: Casa (Paso 3 de 3)
    expect(screen.getByText('¿Dónde está tu casa?')).toBeInTheDocument();
    expect(
      screen.getByText('Usamos tu ubicación para calcular el recorrido')
    ).toBeInTheDocument();

    // Simular escritura de dirección y continuar al mapa
    fireEvent.click(screen.getByRole('button', { name: /Escribir dirección/i }));
    const input = screen.getByLabelText('Escribir dirección de casa');
    fireEvent.change(input, { target: { value: 'Av. 21 de Mayo 500' } });

    fireEvent.click(
      screen.getByRole('button', { name: /Ubicar "Av\. 21 de Mayo 500" en el mapa/i })
    );

    // Pantalla 5: Confirmar
    expect(screen.getByText('Revisa y confirma')).toBeInTheDocument();
    expect(screen.getByTestId('mock-map')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Guardar/i }));

    // Pantalla 6: Menú Principal (solo transporte público, sin bencina)
    expect(screen.getByRole('heading', { name: 'Sede Arica' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ir a la sede/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Volver a casa/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Micros y paraderos/i })).toBeInTheDocument();
    expect(screen.queryByText(/bencina/i)).not.toBeInTheDocument();

    // Al volver a montar la app, abre directo en Menú Principal sin repetir bienvenida
    unmount();
    render(<App />);
    expect(
      screen.queryByText('Compara cómo ir y volver de tu sede')
    ).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sede Arica' })).toBeInTheDocument();
  });

  it('permite borrar todo en Ajustes y volver a la pantalla de Bienvenida', () => {
    window.localStorage.setItem(
      'micro_app_config_v1',
      JSON.stringify({
        cityId: 'concepcion',
        campusId: 'concepcion-talcahuano',
        home: {
          address: 'Calle O’Higgins 400, Concepción',
          lat: -36.826,
          lng: -73.049,
          source: 'search',
        },
        onboardingCompleted: true,
        updatedAt: '2026-11-28T16:00:00.000Z',
      })
    );

    render(<App />);
    // Ajustes ahora se abre desde el engranaje en Perfil (sin botón en barra inferior)
    fireEvent.click(screen.getAllByRole('button', { name: /Perfil/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Abrir Ajustes/i }));
    fireEvent.click(screen.getByRole('button', { name: /Borrar todo/i }));
    fireEvent.click(screen.getByRole('button', { name: /Sí, borrar todo/i }));

    expect(
      screen.getByText('Compara cómo ir y volver de tu sede')
    ).toBeInTheDocument();
  });
});
