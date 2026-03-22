import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { AudienceContext } from '@/lib/aiProviderService';
import { useDjSessionStore } from '@/store/useDjSessionStore';

const VENUE_OPTIONS: AudienceContext['venue'][] = [
  'Club',
  'Festival',
  'House Party',
  'Bar',
  'Wedding',
  'Online Stream',
  'Practice',
];

const GENRE_OPTIONS = [
  'House',
  'Techno',
  'Hip-Hop',
  'R&B',
  'Drum & Bass',
  'Afrobeats',
  'Pop',
  'Latin',
  'Reggaeton',
  'Garage',
  'Trance',
  'Mixed',
];

const EXPERIENCE_OPTIONS: AudienceContext['crowdExperience'][] = [
  'Beginners',
  'Mixed',
  'Experienced',
  'Industry',
];

interface AudienceContextModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AudienceContextModal = ({ open, onOpenChange }: AudienceContextModalProps) => {
  const currentContext = useDjSessionStore((state) => state.audienceContext);
  const setAudienceContext = useDjSessionStore((state) => state.setAudienceContext);

  const [venue, setVenue] = useState<AudienceContext['venue']>('Club');
  const [crowdEnergy, setCrowdEnergy] = useState(6);
  const [genres, setGenres] = useState<string[]>(['House']);
  const [crowdExperience, setCrowdExperience] = useState<AudienceContext['crowdExperience']>('Mixed');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) {
      return;
    }

    setVenue(currentContext?.venue ?? 'Club');
    setCrowdEnergy(currentContext?.crowdEnergy ?? 6);
    setGenres(currentContext?.genres.length ? currentContext.genres : ['House']);
    setCrowdExperience(currentContext?.crowdExperience ?? 'Mixed');
    setNotes(currentContext?.notes ?? '');
  }, [currentContext, open]);

  const toggleGenre = (genre: string) => {
    setGenres((current) => {
      if (current.includes(genre)) {
        return current.length === 1 ? current : current.filter((entry) => entry !== genre);
      }
      return [...current, genre];
    });
  };

  const handleSave = () => {
    setAudienceContext({
      venue,
      crowdEnergy,
      genres,
      crowdExperience,
      notes: notes.trim() || undefined,
    });
    onOpenChange(false);
  };

  const handleClear = () => {
    setAudienceContext(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl border-white/10 bg-[#0d1117] text-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Users className="h-5 w-5 text-primary" />
            Set Your Audience
          </DialogTitle>
          <DialogDescription>
            Help the AI understand who you&apos;re playing for.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section className="space-y-2">
            <div className="text-xs font-medium text-white/88">Venue type</div>
            <div className="flex flex-wrap gap-2">
              {VENUE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setVenue(option)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    venue === option
                      ? 'border-primary/35 bg-primary/15 text-primary'
                      : 'border-white/10 bg-white/[0.03] text-white/68 hover:border-white/20 hover:text-white/88'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-white/88">Expected Energy Level</div>
                <p className="text-[11px] text-white/48">1 = Chill/Ambient, 10 = Peak Time Rave</p>
              </div>
              <div className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs font-mono text-amber-200">
                {crowdEnergy}/10
              </div>
            </div>
            <Slider
              min={1}
              max={10}
              step={1}
              value={[crowdEnergy]}
              onValueChange={(value) => setCrowdEnergy(value[0] ?? 6)}
            />
          </section>

          <section className="space-y-2">
            <div className="text-xs font-medium text-white/88">Genre focus</div>
            <div className="flex flex-wrap gap-2">
              {GENRE_OPTIONS.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => toggleGenre(genre)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    genres.includes(genre)
                      ? 'border-amber-400/35 bg-amber-400/12 text-amber-200'
                      : 'border-white/10 bg-white/[0.03] text-white/68 hover:border-white/20 hover:text-white/88'
                  }`}
                >
                  {genre}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <div className="text-xs font-medium text-white/88">Crowd experience</div>
            <div className="flex flex-wrap gap-2">
              {EXPERIENCE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCrowdExperience(option)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    crowdExperience === option
                      ? 'border-emerald-400/35 bg-emerald-400/12 text-emerald-200'
                      : 'border-white/10 bg-white/[0.03] text-white/68 hover:border-white/20 hover:text-white/88'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <div className="text-xs font-medium text-white/88">Anything else the AI should know?</div>
            <Textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value.slice(0, 200))}
              placeholder="e.g. outdoor festival, mainly 20s crowd, last set before headliner"
              className="min-h-24 resize-none border-white/10 bg-black/20 text-sm"
              maxLength={200}
            />
            <div className="text-right text-[11px] text-white/42">{notes.length}/200</div>
          </section>

          <div className="flex items-center justify-between gap-3 border-t border-white/8 pt-4">
            <Button variant="ghost" size="sm" onClick={handleClear}>
              Clear
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button variant="hero" size="sm" onClick={handleSave}>
                Save Audience
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
