import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { Camera, Clapperboard, Star, Clock, Calendar, ChevronRight, RotateCcw, ThumbsUp, ThumbsDown, Sparkles, AlertCircle, X, Play, Image as ImageIcon } from 'lucide-react';

const MovieMatcher = () => {
  const [step, setStep] = useState('intro'); // intro, genres, mood, era, loading, result, error
  const [preferences, setPreferences] = useState({
    genres: [],
    mood: '',
    era: ''
  });
  const [recommendation, setRecommendation] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  
  // API Keys
  const geminiApiKey = import.meta.env.VITE_GEMINI_API_KEY || ""; // Injected at runtime
  const tmdbApiKey = "929db1d7577b2b4ea46c616021ea6b7c";

  const genresList = [
    { id: 'action', label: 'Action', emoji: '💥' },
    { id: 'comedy', label: 'Comedy', emoji: '😂' },
    { id: 'drama', label: 'Drama', emoji: '🎭' },
    { id: 'scifi', label: 'Sci-Fi', emoji: '🚀' },
    { id: 'horror', label: 'Horror', emoji: '👻' },
    { id: 'romance', label: 'Romance', emoji: '❤️' },
    { id: 'thriller', label: 'Thriller', emoji: '🔍' },
    { id: 'fantasy', label: 'Fantasy', emoji: '🐉' },
    { id: 'animation', label: 'Animation', emoji: '🎨' },
    { id: 'documentary', label: 'Documentary', emoji: '📹' }
  ];

  const moodsList = [
    { id: 'feel-good', label: 'Feel Good', desc: 'Light & Happy' },
    { id: 'mind-bending', label: 'Mind Bending', desc: 'Complex & Deep' },
    { id: 'adrenaline', label: 'Adrenaline', desc: 'Fast & Furious' },
    { id: 'emotional', label: 'Emotional', desc: 'Bring Tissues' },
    { id: 'dark', label: 'Dark', desc: 'Gritty & Intense' },
    { id: 'chill', label: 'Chill', desc: 'Relaxing background' }
  ];

  const erasList = [
    { id: 'modern', label: 'Modern Era', desc: '2010 - Present' },
    { id: '2000s', label: 'The 2000s', desc: '2000 - 2009' },
    { id: '90s', label: 'The 90s', desc: '1990 - 1999' },
    { id: 'classics', label: 'Classics', desc: 'Pre-1990' }
  ];

  const toggleGenre = (id) => {
    setPreferences(prev => {
      const current = prev.genres;
      if (current.includes(id)) {
        return { ...prev, genres: current.filter(g => g !== id) };
      } else {
        if (current.length >= 3) return prev; // Limit to 3
        return { ...prev, genres: [...current, id] };
      }
    });
  };

  const handleMoodSelect = (id) => {
    setPreferences(prev => ({ ...prev, mood: id }));
    setStep('era');
  };

  const handleEraSelect = (id) => {
    // This state update is async, so we pass the new state directly to makeDecision
    const newPrefs = { ...preferences, era: id };
    setPreferences(newPrefs);
    makeDecision(newPrefs);
  };

  const fetchTMDBDetails = async (title, year) => {
    try {
      // 1. Search for the movie
      const searchRes = await fetch(
        `https://api.themoviedb.org/3/search/movie?api_key=${tmdbApiKey}&query=${encodeURIComponent(title)}&year=${year}`
      );
      const searchData = await searchRes.json();
      
      if (!searchData.results || searchData.results.length === 0) return null;
      
      const movie = searchData.results[0];
      
      // 2. Get Videos (Trailers)
      const videoRes = await fetch(
        `https://api.themoviedb.org/3/movie/${movie.id}/videos?api_key=${tmdbApiKey}`
      );
      const videoData = await videoRes.json();
      const trailer = videoData.results.find(
        (v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser")
      );

      return {
        poster: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
        backdrop: movie.backdrop_path ? `https://image.tmdb.org/t/p/original${movie.backdrop_path}` : null,
        trailerUrl: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
        tmdbRating: movie.vote_average
      };
    } catch (e) {
      console.error("TMDB Fetch Error", e);
      return null;
    }
  };

  const makeDecision = async (finalPrefs) => {
    setStep('loading');
    setErrorMsg('');

    try {
      const prompt = `Recommend a SINGLE movie based on these preferences:
      Genres: ${finalPrefs.genres.join(', ')}
      Mood: ${finalPrefs.mood}
      Era: ${finalPrefs.era}
      
      Return ONLY a JSON object with this exact schema (no markdown formatting):
      {
        "title": "Movie Title",
        "year": "Release Year (YYYY format)",
        "director": "Director Name",
        "runtime": "Runtime in minutes (number)",
        "rating": "IMDb Rating (number)",
        "genres": ["Genre1", "Genre2"],
        "plot": "A short, engaging plot summary (max 2 sentences).",
        "why": "A brief explanation of why it fits the mood.",
        "streaming": "Where it might be streaming (e.g., Netflix, Hulu - generic)",
        "funFact": "One short interesting trivia fact about the movie."
      }`;

      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${geminiApiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: prompt }]
          }]
        })
      });

      if (!response.ok) throw new Error('API request failed');

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (!text) throw new Error('No data received');

      // Clean the text to ensure it's valid JSON (remove markdown code blocks if present)
      const cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();
      
      let movieData;
      try {
        movieData = JSON.parse(cleanText);
      } catch (e) {
        console.error("JSON Parse Error", text);
        throw new Error("Failed to parse recommendation");
      }

      // Validation to prevent errors
      if (!movieData || typeof movieData !== 'object') {
        throw new Error('Invalid data structure');
      }

      if (!Array.isArray(movieData.genres)) {
        movieData.genres = movieData.genres ? [movieData.genres] : ['Unknown'];
      }

      // Fetch visuals from TMDB
      const visuals = await fetchTMDBDetails(movieData.title, movieData.year);
      
      setRecommendation({ ...movieData, ...visuals });
      setStep('result');

    } catch (err) {
      console.error(err);
      setErrorMsg("Oops! The AI director dropped the script. Please try again.");
      setStep('error');
    }
  };

  const resetApp = () => {
    setStep('genres');
    setPreferences({ genres: [], mood: '', era: '' });
    setRecommendation(null);
  };

  // --- Components ---

  const ProgressBar = ({ current, total }) => (
    <div className="w-full bg-slate-800 h-1.5 fixed top-0 left-0 z-50">
      <div 
        className="bg-indigo-500 h-full transition-all duration-500 ease-out"
        style={{ width: `${(current / total) * 100}%` }}
      />
    </div>
  );

  if (step === 'intro') {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="mb-8 relative">
          <div className="absolute inset-0 bg-indigo-500 blur-3xl opacity-20 rounded-full animate-pulse"></div>
          <Clapperboard size={80} className="text-indigo-400 relative z-10" />
        </div>
        <h1 className="text-4xl md:text-6xl font-black mb-6 bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400">
          Movie Matcher
        </h1>
        <p className="text-slate-400 text-lg md:text-xl max-w-md mb-10 leading-relaxed">
          Stop scrolling for hours. Let AI find the perfect movie for your mood in seconds.
        </p>
        <button 
          onClick={() => setStep('genres')}
          className="group relative px-8 py-4 bg-white text-slate-900 font-bold rounded-full text-lg shadow-[0_0_20px_rgba(255,255,255,0.3)] hover:shadow-[0_0_30px_rgba(255,255,255,0.5)] transition-all transform hover:-translate-y-1 flex items-center gap-2"
        >
          Start Matching
          <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
        </button>
      </div>
    );
  }

  if (step === 'genres') {
    return (
      <div className="min-h-screen bg-slate-950 text-white p-6 pb-24">
        <ProgressBar current={1} total={3} />
        <div className="max-w-2xl mx-auto mt-12">
          <h2 className="text-3xl font-bold mb-2">Pick Genres</h2>
          <p className="text-slate-400 mb-8">Select up to 3 that interest you right now.</p>
          
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {genresList.map(g => {
              const isSelected = preferences.genres.includes(g.id);
              return (
                <button
                  key={g.id}
                  onClick={() => toggleGenre(g.id)}
                  className={`p-4 rounded-2xl border-2 text-left transition-all duration-200 flex flex-col gap-2
                    ${isSelected 
                      ? 'border-indigo-500 bg-indigo-500/10 shadow-[0_0_15px_rgba(99,102,241,0.3)] scale-[1.02]' 
                      : 'border-slate-800 bg-slate-900/50 hover:border-slate-600 hover:bg-slate-800'
                    }
                  `}
                >
                  <span className="text-2xl">{g.emoji}</span>
                  <span className={`font-semibold ${isSelected ? 'text-indigo-300' : 'text-slate-300'}`}>
                    {g.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-slate-950 via-slate-950 to-transparent">
            <div className="max-w-2xl mx-auto">
              <button 
                onClick={() => setStep('mood')}
                disabled={preferences.genres.length === 0}
                className={`w-full py-4 rounded-xl font-bold text-lg transition-all flex items-center justify-center gap-2
                  ${preferences.genres.length > 0 
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg cursor-pointer' 
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }
                `}
              >
                Next Step <ChevronRight size={20} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'mood') {
    return (
      <div className="min-h-screen bg-slate-950 text-white p-6 pb-24">
        <ProgressBar current={2} total={3} />
        <div className="max-w-2xl mx-auto mt-12">
          <button onClick={() => setStep('genres')} className="text-slate-500 hover:text-white mb-6 flex items-center gap-2">
            <RotateCcw size={16} /> Back
          </button>
          <h2 className="text-3xl font-bold mb-2">What's the Vibe?</h2>
          <p className="text-slate-400 mb-8">How do you want to feel?</p>
          
          <div className="space-y-3">
            {moodsList.map(m => (
              <button
                key={m.id}
                onClick={() => handleMoodSelect(m.id)}
                className="w-full p-5 rounded-2xl bg-slate-900/50 border-2 border-slate-800 hover:border-indigo-500 hover:bg-slate-800 text-left group transition-all"
              >
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-xl font-bold text-white group-hover:text-indigo-300">{m.label}</h3>
                    <p className="text-slate-400 text-sm">{m.desc}</p>
                  </div>
                  <ChevronRight className="text-slate-600 group-hover:text-indigo-400 group-hover:translate-x-1 transition-all" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (step === 'era') {
    return (
      <div className="min-h-screen bg-slate-950 text-white p-6 pb-24">
        <ProgressBar current={3} total={3} />
        <div className="max-w-2xl mx-auto mt-12">
          <button onClick={() => setStep('mood')} className="text-slate-500 hover:text-white mb-6 flex items-center gap-2">
            <RotateCcw size={16} /> Back
          </button>
          <h2 className="text-3xl font-bold mb-2">Time Travel?</h2>
          <p className="text-slate-400 mb-8">Pick an era for your movie.</p>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {erasList.map(e => (
              <button
                key={e.id}
                onClick={() => handleEraSelect(e.id)}
                className="p-6 rounded-2xl bg-slate-900/50 border-2 border-slate-800 hover:border-indigo-500 hover:bg-slate-800 text-left transition-all h-full flex flex-col justify-center"
              >
                <h3 className="text-xl font-bold text-white mb-1">{e.label}</h3>
                <p className="text-slate-400 text-sm">{e.desc}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (step === 'loading') {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <div className="w-16 h-16 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-8"></div>
        <h2 className="text-2xl font-bold animate-pulse">Analyzing Scripts...</h2>
        <p className="text-slate-400 mt-2">Checking with the director</p>
      </div>
    );
  }

  if (step === 'error') {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mb-6 text-red-400">
          <AlertCircle size={32} />
        </div>
        <h2 className="text-2xl font-bold mb-2">Cut! That didn't work.</h2>
        <p className="text-slate-400 mb-8 max-w-sm">{errorMsg}</p>
        <button 
          onClick={resetApp}
          className="px-8 py-3 bg-white text-slate-900 font-bold rounded-full hover:bg-indigo-50 transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (step === 'result' && recommendation) {
    return (
      <div className="min-h-screen bg-slate-950 text-white overflow-y-auto relative">
        {/* Backdrop Effect */}
        {recommendation.backdrop ? (
          <div 
            className="fixed inset-0 bg-cover bg-center z-0 pointer-events-none"
            style={{ 
              backgroundImage: `url(${recommendation.backdrop})`,
              filter: 'blur(20px) brightness(0.3)'
            }}
          />
        ) : (
          <div className="fixed inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-indigo-900/20 via-slate-950 to-slate-950 pointer-events-none z-0" />
        )}
        
        <div className="relative z-10 max-w-5xl mx-auto p-6 md:py-12">
          {/* Header Actions */}
          <div className="flex justify-between items-center mb-8">
            <button 
              onClick={resetApp}
              className="text-slate-200 hover:text-white flex items-center gap-2 px-4 py-2 rounded-full bg-black/40 backdrop-blur-md border border-white/10 transition-all hover:bg-black/60"
            >
              <RotateCcw size={16} /> New Search
            </button>
          </div>

          {/* Main Layout */}
          <div className="flex flex-col md:flex-row gap-8 items-start">
            
            {/* Poster Image (Left Side on Desktop) */}
            <div className="w-full md:w-1/3 flex-shrink-0">
               {recommendation.poster ? (
                 <img 
                  src={recommendation.poster} 
                  alt={recommendation.title} 
                  className="w-full rounded-2xl shadow-2xl border border-white/10 transform hover:scale-[1.02] transition-transform duration-500"
                 />
               ) : (
                 <div className="w-full aspect-[2/3] bg-slate-800 rounded-2xl flex items-center justify-center border border-white/5">
                   <ImageIcon className="w-16 h-16 text-slate-600" />
                 </div>
               )}
               
               {/* Watch Trailer Button - Prominently below poster on mobile or below poster on desktop */}
               {recommendation.trailerUrl && (
                 <a 
                   href={recommendation.trailerUrl} 
                   target="_blank" 
                   rel="noopener noreferrer"
                   className="mt-4 w-full py-4 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-red-900/20 group"
                 >
                   <Play size={20} fill="currentColor" className="group-hover:scale-110 transition-transform"/> Watch Trailer
                 </a>
               )}
            </div>

            {/* Details Content (Right Side) */}
            <div className="flex-1">
              <div className="bg-black/40 backdrop-blur-xl rounded-3xl border border-white/10 overflow-hidden shadow-2xl">
                <div className="p-8 md:p-10">
                  {/* Title Section */}
                  <div className="mb-6">
                    <div className="flex flex-wrap gap-2 mb-4">
                      {(recommendation.genres || []).map((g, i) => (
                        <span key={i} className="px-3 py-1 bg-indigo-500/30 text-indigo-200 text-xs font-bold uppercase tracking-wider rounded-full border border-indigo-400/20">
                          {g}
                        </span>
                      ))}
                    </div>
                    <h1 className="text-4xl md:text-5xl font-black mb-3 text-white leading-tight drop-shadow-lg">
                      {recommendation.title}
                    </h1>
                    <div className="flex flex-wrap items-center gap-4 text-slate-300 text-sm md:text-base font-medium">
                      <span className="flex items-center gap-1"><Calendar size={16} /> {recommendation.year}</span>
                      <span className="flex items-center gap-1"><Clock size={16} /> {recommendation.runtime}m</span>
                      <span className="flex items-center gap-1 text-yellow-400"><Star size={16} fill="currentColor" /> {recommendation.rating}/10</span>
                    </div>
                  </div>

                  {/* Content Grid */}
                  <div className="space-y-6 mb-8">
                    <div>
                      <h3 className="text-lg font-bold text-white mb-2">The Plot</h3>
                      <p className="text-slate-200 leading-relaxed text-lg">
                        {recommendation.plot}
                      </p>
                    </div>
                    
                    <div className="bg-indigo-600/20 p-6 rounded-2xl border border-indigo-500/30">
                      <h3 className="text-sm font-bold text-indigo-300 uppercase tracking-wider mb-2 flex items-center gap-2">
                        <Sparkles size={16} /> Why it fits your vibe
                      </h3>
                      <p className="text-white italic">
                        "{recommendation.why}"
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/10">
                      <div>
                        <h4 className="text-slate-400 text-xs uppercase tracking-wider font-bold mb-1">Director</h4>
                        <p className="text-white font-medium">{recommendation.director}</p>
                      </div>
                      <div>
                        <h4 className="text-slate-400 text-xs uppercase tracking-wider font-bold mb-1">Streaming</h4>
                        <p className="text-white font-medium truncate">{recommendation.streaming || "Check local availability"}</p>
                      </div>
                    </div>
                    
                    <div className="pt-2">
                      <h4 className="text-slate-400 text-xs uppercase tracking-wider font-bold mb-1">Did you know?</h4>
                      <p className="text-slate-300 text-sm">{recommendation.funFact}</p>
                    </div>
                  </div>

                  {/* Footer Actions */}
                  <div className="flex flex-col sm:flex-row gap-4 pt-6 border-t border-white/10">
                    <button 
                      onClick={() => makeDecision(preferences)}
                      className="flex-1 bg-white text-slate-900 font-bold py-4 rounded-xl hover:bg-indigo-50 transition-colors flex items-center justify-center gap-2"
                    >
                      <RotateCcw size={20} /> Another Like This
                    </button>
                    <div className="flex gap-2">
                      <button className="p-4 rounded-xl bg-white/10 text-slate-300 hover:text-green-400 hover:bg-white/20 transition-colors border border-white/5">
                        <ThumbsUp size={24} />
                      </button>
                      <button className="p-4 rounded-xl bg-white/10 text-slate-300 hover:text-red-400 hover:bg-white/20 transition-colors border border-white/5">
                        <ThumbsDown size={24} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

// Exporting the component to ensure accessibility
export default MovieMatcher;