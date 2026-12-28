import { describe, it, expect } from 'vitest';
import catalog from '../../config/production-image-routes.json';
import { getGptImageQualityOptions, isGptImageModel } from '../config/imageModels';
import { getSelectedImageRoute, getImageRouteSizeOptions, getImageRoutePointCost, getImageRouteOptions } from '../config/imageRoutes';
import { getEditableRoutesForModel } from '../config/imageEditCapabilities';

describe('image catalog', () => {
  it.each([
    ['nano-banana', 6, '4K线路'], ['nano-banana-3', 3, 'routek'],
    ['gpt-image-2', 5, '原生4K'], ['gpt-image-2.5-sunburst', 7, '原生4K'],
    ['gpt-image-2.6-sunburst', 4, '特价4K'],
  ] as const)('%s uses the default and exposes all paid routes', (id, count, line) => {
    const defaults = catalog.routes.filter(r => r.modelFamily === id && r.isDefaultRoute);
    expect(defaults.map(r => r.line)).toEqual([line]);
    expect(getSelectedImageRoute(id).line).toBe(line);
    expect(getImageRouteOptions(id)).toHaveLength(count);
    expect(getEditableRoutesForModel(id)).toHaveLength(count);
    expect(getEditableRoutesForModel(id)[0].routeLine).toBe(line);
  });
  it('exposes updated names and 1K/2K/4K prices', () => {
    expect(getSelectedImageRoute('nano-banana').label).toBe('4K线路');
    expect(getSelectedImageRoute('nano-banana-3').label).toBe('稳定线路');
    for (const route of [
      getSelectedImageRoute('gpt-image-2.5-sunburst', '特价线路'),
      getSelectedImageRoute('gpt-image-2.6-sunburst'),
    ]) {
      expect(['1k','2k','4k'].map(size => getImageRoutePointCost(route, size))).toEqual([2.5,3,3.5]);
    }
  });
  it('separates direct keys and preserves tiered prices', () => {
    expect(getImageRouteOptions('gpt-image-2', {directKeyOnly:true})).toHaveLength(2);
    for (const route of catalog.routes) {
      const current = getSelectedImageRoute(route.modelFamily, route.line);
      expect(current.id).toBe(route.id);
      for (const [size, spec] of Object.entries(route.sizeOverrides || {})) {
        expect(getImageRoutePointCost(current, size)).toBe(spec.pointCost);
      }
    }
    const direct = getSelectedImageRoute('nano-banana-3', 'directapi');
    expect(getImageRoutePointCost(direct, '2k', true)).toBe(9);
    expect(getImageRoutePointCost(direct, '8k')).toBe(10);
    const gpt = 'gpt-image-2.6-sunburst';
    expect(isGptImageModel(gpt)).toBe(true);
    const stable = getSelectedImageRoute(gpt, '稳定线路');
    expect(getImageRoutePointCost(stable, '4k')).toBe(6);
    expect(getGptImageQualityOptions(gpt,stable.line,stable.supportedQualities)).toEqual(['low','medium','high','xhigh','max']);
    expect(getImageRouteSizeOptions(getSelectedImageRoute(gpt,'动态图片'), ['1k','2k','4k'])).toEqual(['1k']);
  });
});
