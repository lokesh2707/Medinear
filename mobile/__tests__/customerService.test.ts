import { apiClient, extractApiErrorMessage, setOnUnauthorizedHandler, setStoredAuthToken } from '../src/api/client';
import { customerService } from '../src/services/customer.service';

jest.mock('expo-secure-store', () => {
  const store: Record<string, string> = {};
  return {
    setItemAsync: jest.fn(async (k: string, v: string) => {
      store[k] = v;
    }),
    getItemAsync: jest.fn(async (k: string) => store[k] ?? null),
    deleteItemAsync: jest.fn(async (k: string) => {
      delete store[k];
    }),
  };
});

describe('customerService & apiClient', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('passes search query, category, and rx params to /medicines', async () => {
    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: { medicines: [{ id: 'med_1', brand_name: 'LipiGuard' }] },
    });

    const result = await customerService.searchMedicines({
      q: 'Lipi',
      category: 'cat_cardio',
      rx: 'rx',
    });

    expect(getSpy).toHaveBeenCalledWith('/medicines', {
      params: { q: 'Lipi', category: 'cat_cardio', rx: 'rx' },
    });
    expect(result).toHaveLength(1);
    expect(result[0].brand_name).toBe('LipiGuard');
  });

  it('looks up medicine by barcode via /medicines/barcode/:code', async () => {
    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: { medicine: { id: 'med_1', barcode: '8901058000012', brand_name: 'LipiGuard 20mg' } },
    });

    const med = await customerService.getMedicineByBarcode(' 8901058000012 ');
    expect(getSpy).toHaveBeenCalledWith('/medicines/barcode/8901058000012');
    expect(med.id).toBe('med_1');
  });

  it('clears token and triggers unauthorized handler on 401 response', async () => {
    await setStoredAuthToken('secret_token_value');
    const onUnauth = jest.fn();
    setOnUnauthorizedHandler(onUnauth);

    const rejectedHandler = (apiClient.interceptors.response as unknown as {
      handlers: Array<{ rejected: (err: unknown) => Promise<never> }>;
    }).handlers[0].rejected;

    await expect(
      rejectedHandler({ response: { status: 401, data: { error: 'Authentication required.' } } })
    ).rejects.toBeDefined();

    expect(onUnauth).toHaveBeenCalledTimes(1);
    setOnUnauthorizedHandler(null);
  });

  it('extracts backend error messages cleanly', () => {
    const msg = extractApiErrorMessage(new Error('Network down'));
    expect(msg).toBe('Network down');
  });
});
