import { SingalongApp } from '../components/SingalongApp';
import { getDefaultSong } from '../data/songs';

export default function Page() {
  const song = getDefaultSong();
  return <SingalongApp song={song} />;
}
