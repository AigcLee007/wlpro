import React, { useEffect, useMemo } from 'react';
import { useSelectionStore } from '../src/store/selectionStore';
import DropUpSelect from './DropUpSelect';
import ModelSelector from './ModelSelector';
import ImageModelIcon from './ImageModelIcon';
import CoinIcon from './CoinIcon';
import {
  DEFAULT_IMAGE_MODEL_ID,
  getDefaultImageSizeForModel,
  getImageModelById,
  getImageModelExtraAspectRatios,
  getImageModelOptions,
  getImageModelSizeOptions,
  getNormalizedImageSizeForModel,
  getGptImageQualityOptions,
  isGptImageModel,
  shouldShowImageSizeSelector,
} from '../src/config/imageModels';
import {
  canUseDirectUserApiKeyForImageModel,
  getLowestCostImageRouteForModel,
  getImageRoutePointCost,
  getImageRouteOptions,
  getImageRouteSizeOptions,
  getImageRoutesByModelFamily,
  getSelectedImageRoute,
} from '../src/config/imageRoutes';
import { useImageRouteCatalog } from '../src/hooks/useImageRouteCatalog';
import { useImageModelCatalog } from '../src/hooks/useImageModelCatalog';

const BASE_RATIO_OPTIONS = [
  { label: '智能', value: 'Smart' },
  { label: '自定义', value: 'Custom' },
  { label: '1:1', value: '1:1' },
  { label: '16:9', value: '16:9' },
  { label: '9:16', value: '9:16' },
  { label: '4:3', value: '4:3' },
  { label: '3:4', value: '3:4' },
  { label: '3:2', value: '3:2' },
  { label: '2:3', value: '2:3' },
  { label: '21:9', value: '21:9' },
  { label: '9:21', value: '9:21' },
  { label: '5:4', value: '5:4' },
];

interface ImageFormConfigProps {
  restrictToDirectKeyCompatible?: boolean;
}

export const ImageFormConfig: React.FC<ImageFormConfigProps> = ({
  restrictToDirectKeyCompatible = false,
}) => {
  const { routes: loadedImageRoutes } = useImageRouteCatalog();
  const { models: loadedModels } = useImageModelCatalog();

  const {
    imageExtras: extras, setImageExtras: change, referenceImages,
    aspectRatio,
    setAspectRatio,
    customRatio,
    setCustomRatio,
    imageSize,
    setImageSize,
    quantity,
    setQuantity,
    imageModel,
    setImageModel,
    imageLine,
    setImageLine,
    gptImageQuality,
    setGptImageQuality,
    gptImageOutputFormat,
    setGptImageOutputFormat,
    gptImageOutputCompression,
    setGptImageOutputCompression,
    gptImageModeration,
    setGptImageModeration,
  } = useSelectionStore();


  const visibleImageModels = useMemo(
    () =>
      getImageModelOptions().filter((model) =>
        model.isActive !== false &&
        (restrictToDirectKeyCompatible ? canUseDirectUserApiKeyForImageModel(model.id) : true),
      ),
    [restrictToDirectKeyCompatible, loadedModels, loadedImageRoutes],
  );

  const currentModel =
    visibleImageModels.find((model) => model.id === imageModel) ||
    visibleImageModels[0] ||
    getImageModelById(imageModel);

  const availableRoutes = useMemo(
    () =>
      getImageRoutesByModelFamily(currentModel.routeFamily).filter((route) => {
        if (route.isActive === false) return false;
        return restrictToDirectKeyCompatible ? route.allowUserApiKeyWithoutLogin === true : !route.directKeyOnly;
      }),
    [currentModel.routeFamily, restrictToDirectKeyCompatible, loadedImageRoutes],
  );

  const imageRouteOptions = useMemo(
    () =>
      getImageRouteOptions(currentModel.id, {
        preferCompatibleFirst: restrictToDirectKeyCompatible,
        recommendCompatible: restrictToDirectKeyCompatible,
        directKeyOnly: restrictToDirectKeyCompatible,
      }),
    [currentModel.id, restrictToDirectKeyCompatible, loadedImageRoutes],
  );

  const rawSizeOptions = getImageModelSizeOptions(currentModel.id);
  const baseSizeOptions = rawSizeOptions;
  const normalizedSize = getNormalizedImageSizeForModel(currentModel.id, imageSize);
  const showLineSelector = availableRoutes.length > 1;
  const showSizeSelector = shouldShowImageSizeSelector(currentModel.id);
  const isGptImage = isGptImageModel(currentModel.id);
  const selectedRoute = useMemo(
    () =>
      availableRoutes.find((route) => route.line === imageLine) ||
      getSelectedImageRoute(currentModel.id, imageLine),
    [availableRoutes, currentModel.id, imageLine, loadedImageRoutes],
  );
  const gptQualityOptions = getGptImageQualityOptions(currentModel.id, selectedRoute?.line, selectedRoute.supportedQualities);
  const sizeOptions = getImageRouteSizeOptions(selectedRoute, baseSizeOptions);
  const effectiveSize = sizeOptions.includes(normalizedSize)
    ? normalizedSize
    : sizeOptions[0] || getDefaultImageSizeForModel(currentModel.id);
  const banana3 = currentModel.id === 'nano-banana-3';
  const animation = selectedRoute.id === 'gpt-image-2.6-sunburst-osodm-1k';
  const canLayer = banana3 && effectiveSize !== '8k' && referenceImages.length > 0;
  const thinkingLevels = [selectedRoute.line === 'routek' ? 'MINIMAL' : 'LOW', 'MEDIUM', 'HIGH'];
  const autoOnly = selectedRoute.line === 'directapi' && extras.thinking === 'LOW';
  const currentUnitCost = getImageRoutePointCost(selectedRoute, effectiveSize, canLayer && extras.layers);
  useEffect(() => {
    if (!canLayer && extras.layers) change({ layers: false });
    if (autoOnly && extras.background !== 'AUTO') change({ background: 'AUTO' });
    if (banana3 && !thinkingLevels.includes(extras.thinking)) change({ thinking: 'MEDIUM' });
  }, [canLayer, autoOnly, banana3, selectedRoute.line, extras, change]);
  const currentQuantity = Math.max(1, Number(quantity || 1));
  const currentTotalCost = currentUnitCost * currentQuantity;

  const commitGptCompression = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setGptImageOutputCompression(null);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;
    setGptImageOutputCompression(Math.max(0, Math.min(100, Math.round(parsed))));
  };

  useEffect(() => {
    if (visibleImageModels.length === 0) return;
    if (visibleImageModels.some((model) => model.id === imageModel)) return;
    setImageModel(visibleImageModels[0]?.id || DEFAULT_IMAGE_MODEL_ID());
  }, [imageModel, setImageModel, visibleImageModels]);

  useEffect(() => {
    if (normalizedSize === imageSize) return;
    setImageSize(normalizedSize || getDefaultImageSizeForModel(currentModel.id));
  }, [currentModel.id, imageSize, normalizedSize, setImageSize]);

  useEffect(() => {
    if (sizeOptions.includes(normalizedSize)) return;
    setImageSize(effectiveSize);
  }, [effectiveSize, normalizedSize, setImageSize, sizeOptions]);

  useEffect(() => {
    if (availableRoutes.length === 0) return;
    if (availableRoutes.some((route) => route.line === imageLine)) return;
    setImageLine((availableRoutes.find(r => r.isDefaultRoute) || availableRoutes[0]).line);
  }, [
    availableRoutes,
    currentModel.id,
    imageLine,
    normalizedSize,
    restrictToDirectKeyCompatible,
    setImageLine,
  ]);

  useEffect(() => {
    if (!isGptImage) return;
    const normalizedQuality = gptQualityOptions.includes(gptImageQuality)
      ? gptImageQuality : gptQualityOptions[0];
    if (normalizedQuality !== gptImageQuality) {
      setGptImageQuality(normalizedQuality);
    }
  }, [
    currentModel.id,
    gptImageQuality,
    isGptImage,
    selectedRoute,
    setGptImageQuality,
  ]);

  const ratioOptions = useMemo(() => {
    const extraRatios = getImageModelExtraAspectRatios(currentModel.id).map((value) => ({
      label: value,
      value,
    }));
    const includeCustom = currentModel.supportsCustomRatio !== false;
    const merged = includeCustom
      ? [...BASE_RATIO_OPTIONS, ...extraRatios]
      : [
          ...BASE_RATIO_OPTIONS.filter((option) => option.value !== 'Custom'),
          ...extraRatios,
        ];

    return merged.filter(
      (option, index) =>
        merged.findIndex((item) => item.value === option.value) === index,
    );
  }, [currentModel.id, currentModel.supportsCustomRatio]);

  const gridClass =
    currentModel.panelLayout === 'nano-banana'
      ? 'grid-cols-[1.15fr_1fr_1.15fr_0.9fr] gap-1.5'
      : currentModel.panelLayout === 'compact'
        ? 'grid-cols-2 gap-2'
        : 'grid-cols-[1.15fr_1fr_1fr] gap-2';

  const modelOptions = useMemo(
    () =>
      visibleImageModels.map((model) => {
        const modelSize = getNormalizedImageSizeForModel(model.id, imageSize);
        const cheapestRoute = getLowestCostImageRouteForModel(model.id, modelSize, {
          directKeyOnly: restrictToDirectKeyCompatible,
        });
        const displayCost = cheapestRoute
          ? getImageRoutePointCost(cheapestRoute, modelSize)
          : model.selectorCost;

        return {
          value: model.id,
          label: model.label,
          cost: model.id === currentModel.id ? currentUnitCost : displayCost,
          icon: <ImageModelIcon iconKind={model.iconKind} variant="selector" />,
        };
      }),
    [imageSize, restrictToDirectKeyCompatible, visibleImageModels, currentModel.id, currentUnitCost],
  );

  if (visibleImageModels.length === 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-6 text-gray-400">
        当前没有可用于直连 API Key 的图像模型。
      </div>
    );
  }

  return (
    <>
      <div className="mb-2">
        <label className="mb-1 block text-[10px] text-gray-500">图像模型</label>
        <ModelSelector
          dropUp
          value={currentModel.id}
          onChange={(value) => {
            setImageModel(value);
            const next = getImageRoutesByModelFamily(getImageModelById(value).routeFamily)
              .filter(r => r.isActive !== false && (restrictToDirectKeyCompatible ? r.allowUserApiKeyWithoutLogin : !r.directKeyOnly));
            setImageLine((next.find(r => r.isDefaultRoute) || next[0])?.line || '');
            setImageSize(getDefaultImageSizeForModel(value));
          }}
          options={modelOptions}
        />
      </div>

      <div className={`grid ${gridClass}`}>
        <div>
          <label className="mb-1 block text-[10px] text-gray-500">画面比例</label>
          <DropUpSelect
            value={aspectRatio}
            onChange={(value) => setAspectRatio(value)}
            options={ratioOptions}
            showRectMarker
          />
          {aspectRatio === 'Custom' && currentModel.supportsCustomRatio !== false && (
            <div className="mt-1 flex items-center gap-1">
              <input
                type="text"
                value={customRatio}
                onChange={(event) => setCustomRatio(event.target.value)}
                placeholder="16:9"
                className="w-full rounded border border-gray-700 bg-gray-900 px-1 py-1 text-[10px] text-white"
              />
            </div>
          )}
        </div>

        {showSizeSelector && (
          <div>
            <label className="mb-1 block text-[10px] text-gray-500">画质尺寸</label>
            <DropUpSelect
              value={effectiveSize}
              onChange={(value) => setImageSize(value)}
              options={sizeOptions.map((value) => ({
                value,
                label: value.toUpperCase(),
              }))}
            />
          </div>
        )}

        {showLineSelector && (
          <div>
            <label className="mb-1 block text-[10px] text-gray-500">线路</label>
            <DropUpSelect
              value={imageLine}
              onChange={(value) => setImageLine(value)}
              options={imageRouteOptions}
            />
            {restrictToDirectKeyCompatible && (
              <div className="mt-1 text-[10px] leading-4 text-cyan-300">
                此处仅展示支持直连 API Key 的线路。
              </div>
            )}
          </div>
        )}

        {isGptImage && (
          <div>
            <label className="mb-1 block text-[10px] text-gray-500">质量</label>
            <DropUpSelect
              value={gptImageQuality}
              onChange={(value) =>
                setGptImageQuality(value as 'auto' | 'low' | 'medium' | 'high' | 'xhigh' | 'max')
              }
              options={gptQualityOptions.map((value) => ({
                value,
                label: ({ auto: '自动', low: '低', medium: '中', high: '高', xhigh: '超高', max: '极高' } as Record<string, string>)[value],
              }))}
            />
          </div>
        )}

        {isGptImage && (
          <div>
            <label className="mb-1 block text-[10px] text-gray-500">格式</label>
            <DropUpSelect
              value={animation ? (extras.gif ? 'gif' : 'png') : gptImageOutputFormat}
              onChange={(value) =>
                animation ? change({ gif: value === 'gif' }) : setGptImageOutputFormat(value as 'png' | 'jpeg' | 'webp')
              }
              options={animation ? [{value: 'gif', label: 'GIF'}, {value: 'png', label: 'PNG'}] : [
                { value: 'png', label: 'PNG' },
                { value: 'jpeg', label: 'JPEG' },
                { value: 'webp', label: 'WebP' },
              ]}
            />
          </div>
        )}

        {isGptImage && (
          <div>
            <label className="mb-1 block text-[10px] text-gray-500">压缩率</label>
            <input
              type="number"
              min={0}
              max={100}
              disabled={animation || gptImageOutputFormat === 'png'}
              value={gptImageOutputCompression ?? ''}
              onChange={(event) => commitGptCompression(event.target.value)}
              placeholder="0-100"
              className="w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white disabled:cursor-not-allowed disabled:opacity-45"
            />
          </div>
        )}

        {isGptImage && (
          <div>
            <label className="mb-1 block text-[10px] text-gray-500">审核强度</label>
            <DropUpSelect
              value={gptImageModeration}
              onChange={(value) => setGptImageModeration(value as 'auto' | 'low')}
              options={[
                { value: 'auto', label: '自动' },
                { value: 'low', label: '低' },
              ]}
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-[10px] text-gray-500">数量</label>
          <DropUpSelect
            value={String(quantity)}
            onChange={(value) => setQuantity(parseInt(value, 10))}
            options={[
              { value: '1', label: '1' },
              { value: '2', label: '2' },
              { value: '4', label: '4' },
              { value: '8', label: '8' },
              { value: '16', label: '16' },
            ]}
          />
        </div>
      </div>

      {banana3 && (
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-gray-400">
          <div>背景
            <DropUpSelect value={extras.background} onChange={background => change({ background })}
              options={[{value:'AUTO',label:'自动'}, ...(!autoOnly ? [
                {value:'OPAQUE',label:'不透明'}, {value:'TRANSPARENT',label:'透明'}] : [])]} />
          </div>
          <div>推理强度
            <DropUpSelect value={extras.thinking} onChange={thinking => change({ thinking })}
              options={thinkingLevels.map(value => ({value, label:value}))} />
          </div>
          <label><input type="checkbox" checked={extras.search} onChange={e => change({search:e.target.checked})} /> 网页搜索</label>
          <label title="需要参考图，8K 不支持分层"><input type="checkbox" disabled={!canLayer}
            checked={canLayer && extras.layers} onChange={e => change({layers:e.target.checked})} /> 分层输出
            {!!selectedRoute.layerSurcharge && ` (+${selectedRoute.layerSurcharge})`}</label>
        </div>
      )}
      {animation && (
        <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-gray-400">
          <div>复杂度<DropUpSelect value={extras.complexity} onChange={complexity => change({complexity})}
            options={['auto','low','medium','high'].map(value => ({value,label:value}))} /></div>
          {extras.gif && <>
            <label>帧数<input className="mt-1 w-full rounded bg-gray-900 p-2" type="number" min={2} max={16}
              value={extras.frames} onChange={e => change({frames:Number(e.target.value)})} /></label>
            <label>帧时长 ms<input className="mt-1 w-full rounded bg-gray-900 p-2" type="number" min={20} max={2000}
              value={extras.duration} onChange={e => change({duration:Number(e.target.value)})} /></label>
          </>}
        </div>
      )}

      <div className="mt-3 rounded-xl border border-yellow-400/[0.18] bg-yellow-400/[0.06] px-3 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] text-gray-400">当前配置消耗</div>
            <div className="mt-0.5 truncate text-[11px] text-gray-500">
              {currentModel.label} / {selectedRoute.label} / {effectiveSize.toUpperCase()} / {currentQuantity} 张
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-yellow-400/20 bg-black/20 px-2.5 py-1.5 text-sm font-semibold text-yellow-300">
            <CoinIcon size={15} />
            {currentTotalCost.toFixed(1)}
          </div>
        </div>
        <div className="mt-2 text-[10px] leading-4 text-gray-500">
          单张 {currentUnitCost.toFixed(1)} 点，最终按数量自动合计。
        </div>
      </div>
    </>
  );
};

export default ImageFormConfig;
