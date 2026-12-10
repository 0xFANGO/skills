// Slot names identify uses of an image. Two cards may use the same source file.
import { showsFrameChrome } from '../themes/framed-ip/scenes.js';

function visitSceneImages(scene, visit) {
  for (const [field, label] of [
    ['image', '配图'],
    ['beforeImage', '对比前'],
    ['afterImage', '对比后'],
    ['avatar', '片尾头像'],
  ])
    visit(scene, field, field, label);
  if (Array.isArray(scene.images))
    scene.images.forEach((_, i) => visit(scene.images, i, 'images.' + i, '配图 ' + (i + 1)));
  if (Array.isArray(scene.items))
    scene.items.forEach((item, i) => {
      if (item) visit(item, 'image', 'items.' + i + '.image', item.label || '插图 ' + (i + 1));
    });
  if (scene.preview) {
    visit(scene.preview, 'image', 'preview.image', '预览配图');
    visit(scene.preview, 'afterImage', 'preview.afterImage', '切换后的配图');
  }
  if (scene.slip) visit(scene.slip, 'sticker', 'slip.sticker', '侧栏贴纸');
}

export function mapSceneImages(scene, transform) {
  const copy = structuredClone(scene);
  visitSceneImages(copy, (owner, field, slot) => {
    if (typeof owner[field] === 'string' && owner[field]) owner[field] = transform(owner[field], slot);
  });
  return copy;
}

// Do not list unused legacy references as visible layers.
function paintsSlot(scene, slot) {
  const template = scene.template ?? (scene.mode === 'screen-focus' && 'screenFocus');
  if (slot === 'image') {
    if (template === 'floatVisual') return !scene.images?.length;
    if (template === 'splitStage' || template === 'conceptFloat') return !scene.clip?.src;
    return template === 'gridConcept';
  }
  if (slot === 'beforeImage' || slot === 'afterImage') return template === 'splitWipe';
  if (slot === 'avatar') return template === 'irisSignoff';
  if (slot.startsWith('images.')) return template === 'floatVisual';
  if (slot.startsWith('items.')) return template === 'visualFlow';
  if (slot.startsWith('preview.'))
    return template === 'chatMockup' && String(scene.variant).toLowerCase() === 'workbench';
  return slot === 'slip.sticker' && template === 'screenFocus';
}

export function listImageLayers(episode, themeAssets = {}, duration = episode.duration) {
  if (episode.videoPrecomposed === true) return [];
  const scenes = episode.scenes || [];
  const layers = [];
  const add = (owner, sceneIndex, slot, label, source, start, end) => {
    if (typeof source !== 'string' || !source || end <= start) return;
    layers.push({
      sceneIndex,
      slot,
      label,
      source,
      start,
      end,
      hidden: owner.hiddenImages?.includes(slot) === true,
    });
  };
  const portrait = ['', 'portrait', '9:16', 'vertical'].includes(
    String(episode.orientation ?? episode.aspect ?? '')
      .trim()
      .toLowerCase()
  );
  const activeScenes = (applyImageEdits(episode).scenes || []).filter((scene) => !scene.omitted);
  if (
    portrait &&
    activeScenes.some((scene) => showsFrameChrome(scene, { orientation: 'portrait', episode }))
  ) {
    const mascotSource = episode.mascot !== undefined ? episode.mascot : episode.sticker;
    add(
      episode,
      -1,
      'sticker',
      '进度条小人',
      mascotSource ?? themeAssets.sticker,
      0,
      duration ?? scenes.at(-1)?.to
    );
  }
  const signoffs = activeScenes.filter((sc) => sc.template === 'irisSignoff' && sc.avatar == null);
  if (signoffs.length) {
    add(
      episode,
      -1,
      'avatar',
      '片尾头像',
      episode.avatar ?? themeAssets.avatar,
      signoffs[0].from,
      signoffs.at(-1).to
    );
  }
  scenes.forEach((scene, i) => {
    const start = Math.max(scene.from, scene.showFrom ?? scene.from);
    const end = Math.min(scene.to, scene.showTo ?? scene.to);
    visitSceneImages(scene, (owner, field, slot, label) => {
      if (!paintsSlot(scene, slot)) return;
      let from = start,
        to = end;
      if (slot.startsWith('images.')) {
        const switches = scene.cues?.switchAt;
        const boundary = (index) =>
          switches?.length
            ? (switches[index - 1] ?? end)
            : start + ((end - start) * index) / scene.images.length;
        if (field > 0) from = Math.max(start, boundary(field));
        if (field + 1 < scene.images.length) to = Math.min(end, boundary(field + 1));
      } else if (slot.startsWith('items.')) {
        const index = Number(slot.split('.')[1]);
        from = Math.max(start, owner.at ?? start + 0.12 + index * 0.22);
      } else if (slot === 'preview.afterImage') {
        from = Math.max(start, owner.switchAt ?? scene.from + (scene.to - scene.from) * 0.52);
      }
      add(scene, i, slot, label, owner[field], from, to);
    });
  });
  return layers;
}

// Derive a render plan; the editable manifest keeps every original path. Null
// entries preserve switching times and the other items' positions.
export function applyImageEdits(episode) {
  if (episode.videoPrecomposed === true) return episode;
  if (!episode.hiddenImages?.length && !episode.scenes?.some((sc) => sc.hiddenImages?.length))
    return episode;
  const result = { ...episode };
  if (episode.hiddenImages?.includes('sticker') || episode.hiddenImages?.includes('mascot')) {
    result.sticker = false;
    result.mascot = false;
  }
  if (episode.hiddenImages?.includes('avatar')) result.avatar = false;
  result.scenes = (episode.scenes || []).map((scene) => {
    if (!scene.hiddenImages?.length) return scene;
    const copy = mapSceneImages(scene, (value, slot) => (scene.hiddenImages.includes(slot) ? null : value));
    if (scene.hiddenImages.includes('avatar')) copy.avatar = false;
    // An image-only card should reveal the presenter when its artwork is removed.
    const noArt = !copy.image && !copy.images?.some(Boolean);
    const imageWasRemoved = scene.hiddenImages.some(
      (slot) => slot === 'image' || slot.startsWith('images.')
    );
    if (
      imageWasRemoved &&
      noArt &&
      ((copy.template === 'floatVisual' && !copy.caption) ||
        (copy.template === 'gridConcept' && !copy.title && !copy.tags?.length) ||
        (['splitStage', 'conceptFloat'].includes(copy.template) &&
          !copy.clip?.src &&
          !copy.title &&
          !copy.badge &&
          !copy.caption &&
          !copy.code?.length &&
          !copy.rows?.length &&
          !copy.clipAnnotations?.length))
    ) {
      delete copy.template;
      copy.mode = 'speaker';
    }
    return copy;
  });
  return result;
}
