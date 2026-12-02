// Pass the saved audio settings when changing the draft several times before saving.
export function setEpisodeBgm(episode, selection, baseAudio = episode.audio) {
  const settings = baseAudio && typeof baseAudio === 'object' ? baseAudio : {};
  const disabled = baseAudio === false || baseAudio === 'off' || settings.enabled === false;
  if (disabled && selection === false) {
    episode.audio = baseAudio;
    return;
  }
  episode.audio = disabled
    ? { ...settings, enabled: true, sfx: false, bgm: selection }
    : { ...settings, bgm: selection };
}
