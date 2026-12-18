import type { SongConfig } from '../../lib/types';
import { zhiDuiNiYouGanJue } from './zhi-dui-ni-you-gan-jue';

/**
 * 曲库入口。
 *
 * 现在：直接返回本地静态配置。
 * 后续接 Supabase 时，只需要把下面的同步读取替换成异步 loader
 * （例如 `loadSongFromDb(id)` / `loadSongsFromDb()`，从 songs 表 + Storage 拼出
 * 同样的 SongConfig 结构），页面侧的消费方式不需要变。
 */
export const songCatalog: SongConfig[] = [zhiDuiNiYouGanJue];

export function getSong(id: string): SongConfig | undefined {
  return songCatalog.find((song) => song.id === id);
}

export function getDefaultSong(): SongConfig {
  const song = songCatalog[0];
  if (!song) {
    throw new Error('曲库为空：请在 src/data/songs 中添加歌曲配置');
  }
  return song;
}
