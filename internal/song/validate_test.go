package song

import (
	"slices"
	"testing"
)

func TestInstruments(t *testing.T) {
	cases := []struct {
		name         string
		chosen       []Instrument
		arrangements []Arrangement
		want         []Instrument
	}{
		{"as chosen", []Instrument{Piano, Guitar, Piano}, []Arrangement{{Kind: Chords, Instrument: Piano}}, []Instrument{Guitar, Piano}},
		{"a tab needs a guitar", []Instrument{Piano}, []Arrangement{{Kind: Tab, Instrument: Piano}}, []Instrument{Guitar, Piano}},
		{"a track has its own", []Instrument{Guitar}, []Arrangement{{Kind: Score, Instrument: Piano, FileID: 1}}, []Instrument{Guitar, Piano}},
		{"without a choice", nil, []Arrangement{{Kind: Chords, Instrument: Piano}}, []Instrument{Piano}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			s := Song{Title: "Song", Instruments: c.chosen, Arrangements: c.arrangements}
			s.normalize()
			if err := s.validate(); err != nil {
				t.Fatal(err)
			}
			if !slices.Equal(s.Instruments, c.want) {
				t.Fatalf("got %v, want %v", s.Instruments, c.want)
			}
		})
	}
}

func TestSharedArrangementsFollowTheSong(t *testing.T) {
	s := Song{Title: "Song", Instruments: []Instrument{Guitar, Piano}, Arrangements: []Arrangement{
		{Kind: Chords, Instrument: Piano, Capo: 2},
		{Kind: Score, Instrument: Piano, FileID: 1, Capo: 2},
	}}
	s.normalize()
	if a := s.Arrangements[0]; a.Instrument != Guitar || a.Capo != 2 {
		t.Fatalf("chords: %+v", a)
	}
	if a := s.Arrangements[1]; a.Instrument != Piano || a.Capo != 0 {
		t.Fatalf("track: %+v", a)
	}
}
