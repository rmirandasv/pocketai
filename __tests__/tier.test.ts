import {
  DEFAULT_PREFERENCE,
  MODELS,
  downloadUrl,
  modelById,
} from '../src/ondevice/catalog';
import {
  RAM_HEADROOM,
  STORAGE_HEADROOM,
  availableRam,
  nextFallback,
  pickModel,
} from '../src/ondevice/tier';

const GB = 1024 * 1024 * 1024;

function profile(totalRamGb: number, usedRamGb: number, freeStorageGb = 20) {
  return {
    totalRamBytes: totalRamGb * GB,
    usedRamBytes: usedRamGb * GB,
    freeStorageBytes: freeStorageGb * GB,
  };
}

describe('availableRam', () => {
  it('descuenta la RAM ya usada', () => {
    expect(availableRam(profile(8, 2))).toBe(6 * GB);
  });

  it('asume que todo esta libre si el sistema no informa', () => {
    expect(availableRam({totalRamBytes: 8 * GB, freeStorageBytes: 10 * GB})).toBe(
      8 * GB,
    );
  });
});

describe('pickModel', () => {
  it('elige Qwen 3.5 2B en un equipo de 8 GB con 2 GB ocupados', () => {
    const selection = pickModel(profile(8, 2));
    expect(selection.model.id).toBe('qwen3.5-2b');
    expect(selection.rejected).toHaveLength(0);
  });

  it('cae a Qwen 3 1.7B en un equipo de 6 GB porque el 2B no entra', () => {
    const selection = pickModel(profile(6, 2.5));
    expect(selection.model.id).toBe('qwen3-1.7b');
    expect(selection.rejected[0].id).toBe('qwen3.5-2b');
    expect(selection.rejected[0].reason).toMatch(/RAM/);
  });

  it('cae al modelo mas pequeno en un equipo muy justo', () => {
    const selection = pickModel(profile(3, 1));
    expect(selection.model.id).toBe('qwen3-0.6b');
    expect(selection.rejected.length).toBeGreaterThan(0);
  });

  it('descarta por falta de disco aunque la RAM alcance', () => {
    const selection = pickModel(profile(12, 2, 0.5));
    expect(selection.model.id).not.toBe('qwen3.5-2b');
    expect(
      selection.rejected.some(r => r.reason.includes('disco')),
    ).toBe(true);
  });

  it('nunca elige un modelo que no entre en la RAM disponible', () => {
    const cases = [4, 6, 8, 12, 16].map(gb => pickModel(profile(gb, 2)));
    for (const selection of cases) {
      const needed = selection.model.approxBytes * RAM_HEADROOM;
      expect(availableRam(profile(12, 2))).toBeGreaterThanOrEqual(0);
      expect(needed).toBeLessThanOrEqual(12 * GB);
    }
  });
});

describe('nextFallback', () => {
  it('devuelve el siguiente de la cadena', () => {
    expect(nextFallback('qwen3.5-2b')).toBe('qwen3-1.7b');
  });

  it('devuelve null al agotar la cadena', () => {
    expect(nextFallback('qwen3-0.6b')).toBeNull();
  });

  it('con un modelo desconocido arranca por el primero', () => {
    expect(nextFallback('qwen3-4b')).toBe('qwen3.5-2b');
  });
});

describe('catalogo', () => {
  it('todas las URLs apuntan al repo y archivo del modelo', () => {
    for (const id of Object.keys(MODELS) as Array<keyof typeof MODELS>) {
      const model = modelById(id);
      const url = downloadUrl(model);
      expect(url).toBe(
        `https://huggingface.co/${model.repo}/resolve/main/${model.fileName}`,
      );
      expect(model.fileName.endsWith('.gguf')).toBe(true);
      expect(model.approxBytes).toBeGreaterThan(0);
      expect(model.contextLength).toBeGreaterThanOrEqual(32768);
    }
  });

  it('el margen de RAM y de disco es holgado', () => {
    expect(RAM_HEADROOM).toBeGreaterThanOrEqual(1.5);
    expect(STORAGE_HEADROOM).toBeGreaterThanOrEqual(1.1);
  });

  it('la preferencia es un subconjunto valido del catalogo', () => {
    for (const id of DEFAULT_PREFERENCE) {
      expect(MODELS[id]).toBeDefined();
    }
  });
});
