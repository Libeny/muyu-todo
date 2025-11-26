import React, { useState, useEffect, useRef } from 'react';
import { Archive, ChevronLeft, ChevronRight, X, Scissors, RotateCcw, Type } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { motion, AnimatePresence } from 'framer-motion';
import './App.css';

const ipcRenderer = window.require ? window.require('electron').ipcRenderer : null;

const FONT_THEMES = [
  'var(--font-default)', // Caveat + Long Cang
  'var(--font-cute)',    // Patrick Hand + ZCOOL KuaiLe
  'var(--font-neat)'     // Indie Flower + Ma Shan Zheng
];

function App() {
  const [activePages, setActivePages] = useState({});
  const [archived, setArchived] = useState([]);
  const [currentPage, setCurrentPage] = useState(0); 
  const [showArchive, setShowArchive] = useState(false);
  const [numLines, setNumLines] = useState(10);
  
  const [isLoaded, setIsLoaded] = useState(false);
  
  // Font State
  const [fontIndex, setFontIndex] = useState(0);
  
  const [showUndo, setShowUndo] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  
  const undoTimerRef = useRef(null);
  const undoIntervalRef = useRef(null); 
  const contentRef = useRef(null);

  useEffect(() => {
    async function load() {
      if (ipcRenderer) {
        try {
          const data = await ipcRenderer.invoke('load-data');
          if (data) {
            setActivePages(data.activePages || {});
            setArchived(data.archived || []);
            setFontIndex(data.fontIndex || 0); // Load font pref
          }
        } catch (e) {
          console.error("Failed to load data", e);
        } finally {
          setIsLoaded(true);
        }
      } else {
        setIsLoaded(true);
      }
    }
    load();
  }, []);

  // Save Data & Font Pref
  useEffect(() => {
    if (ipcRenderer && isLoaded) {
      ipcRenderer.invoke('save-data', { activePages, archived, fontIndex });
    }
  }, [activePages, archived, isLoaded, fontIndex]);

  // Apply Font
  useEffect(() => {
    document.documentElement.style.setProperty('--font-current', FONT_THEMES[fontIndex]);
  }, [fontIndex]);

  useEffect(() => {
    if (!contentRef.current) return;
    const calculateLines = () => {
      const height = contentRef.current.clientHeight;
      const lineHeight = 50; 
      const available = height - 10; 
      const lines = Math.floor(available / lineHeight);
      setNumLines(Math.max(5, lines));
    };
    const observer = new ResizeObserver(calculateLines);
    observer.observe(contentRef.current);
    calculateLines();
    return () => observer.disconnect();
  }, []);

  const toggleFont = () => {
    setFontIndex(prev => (prev + 1) % FONT_THEMES.length);
  };

  const getDataPageIndex = (uiPage) => {
    if (uiPage === 0) return 0; 
    return uiPage - 1;
  };

  const updateItem = (lineIndex, text, completed) => {
    if (currentPage === 0) return; 

    const dataIndex = getDataPageIndex(currentPage);
    setActivePages(prev => {
      const newPages = { ...prev };
      const pageData = newPages[dataIndex] || { id: uuidv4(), items: [] };
      const newItems = [...pageData.items];
      while (newItems.length <= lineIndex) newItems.push({ text: '', completed: false });
      
      const currentStyle = newItems[lineIndex]?.style || {};
      let newStyle = currentStyle;
      
      if (completed && !newItems[lineIndex]?.completed) {
        newStyle = {
           rotation: (Math.random() * 3 - 1.5).toFixed(1), 
        };
      }

      newItems[lineIndex] = { text, completed, style: newStyle };
      newPages[dataIndex] = { ...pageData, items: newItems };
      return newPages;
    });
  };

  const tearOffPage = () => {
    if (currentPage === 0) return;
    
    const targetIndex = getDataPageIndex(currentPage);
    const currentData = activePages[targetIndex];
    
    const isEmpty = !currentData || !currentData.items || currentData.items.every(i => !i.text.trim());

    if (!isEmpty) {
      const noteToArchive = {
        ...currentData,
        date: new Date().toLocaleDateString(),
        archivedAt: Date.now()
      };
      setArchived(prev => [noteToArchive, ...prev]);
    }

    setActivePages(prev => {
      const newPages = {};
      const indices = Object.keys(prev).map(Number).sort((a, b) => a - b);
      
      indices.forEach(idx => {
        if (idx < targetIndex) {
          newPages[idx] = prev[idx];
        } else if (idx > targetIndex) {
          newPages[idx - 1] = prev[idx]; 
        }
      });
      return newPages;
    });

    if (!isEmpty) {
      startUndoTimer();
    }
  };

  const startUndoTimer = () => {
    setShowUndo(true);
    setUndoCount(10); 

    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    if (undoIntervalRef.current) clearInterval(undoIntervalRef.current);

    undoTimerRef.current = setTimeout(() => {
      setShowUndo(false);
      clearInterval(undoIntervalRef.current);
    }, 10000);

    undoIntervalRef.current = setInterval(() => {
      setUndoCount(prev => Math.max(0, prev - 1));
    }, 1000);
  };

  const handleUndo = () => {
    if (archived.length === 0) return;
    
    const [lastArchived, ...remainingArchived] = archived;
    const targetIndex = getDataPageIndex(currentPage);

    setActivePages(prev => {
      const newPages = {};
      const indices = Object.keys(prev).map(Number).sort((a, b) => a - b);
      
      newPages[targetIndex] = lastArchived;

      indices.forEach(idx => {
        if (idx < targetIndex) {
          newPages[idx] = prev[idx];
        } else {
          newPages[idx + 1] = prev[idx];
        }
      });
      
      return newPages;
    });
    
    setArchived(remainingArchived);
    
    setShowUndo(false);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    if (undoIntervalRef.current) clearInterval(undoIntervalRef.current);
  };

  const handleRestore = (noteId) => {
    const noteToRestore = archived.find(n => n.id === noteId);
    if (!noteToRestore) return;

    const targetIndex = getDataPageIndex(currentPage === 0 ? 1 : currentPage);
    
    if (confirm("Insert this note here?")) {
      setActivePages(prev => {
        const newPages = {};
        const indices = Object.keys(prev).map(Number).sort((a, b) => a - b);
        
        newPages[targetIndex] = { ...noteToRestore }; 

        indices.forEach(idx => {
          if (idx < targetIndex) {
            newPages[idx] = prev[idx];
          } else {
            newPages[idx + 1] = prev[idx];
          }
        });
        return newPages;
      });
      
      setArchived(prev => prev.filter(n => n.id !== noteId));
      setShowArchive(false);
    }
  };

  const renderLines = () => {
    const lines = [];
    const dataIndex = getDataPageIndex(currentPage === 0 ? 1 : currentPage);
    const pageData = activePages[dataIndex] || { items: [] };
    
    // Check if we have hidden items
    const hasMore = pageData.items.length > numLines;
    // Check if any of the hidden items actually have text (ignore empty tail)
    const hasHiddenContent = pageData.items.slice(numLines).some(i => i.text.trim() !== '');

    for (let i = 0; i < numLines; i++) {
      const item = pageData.items[i] || { text: '', completed: false };
      const style = item.style || { rotation: -1 }; 

      lines.push(
        <div key={i} className="todo-item">
          <div 
            className={`checkbox ${item.completed ? 'checked' : ''}`} 
            onClick={() => updateItem(i, item.text, !item.completed)}
          >
            {item.completed && <span className="checkmark">✔</span>}
          </div>
          
          <div className="input-wrapper">
             <input
               className={`todo-input ${item.completed ? 'completed' : ''}`}
               value={item.text}
               onChange={(e) => updateItem(i, e.target.value, item.completed)}
               spellCheck={false}
               disabled={currentPage === 0}
             />
             
             <div className={`text-mirror ${item.completed ? 'visible' : ''}`}>
               {item.text}
               <div className="strikethrough-line" style={{ 
                 transform: `rotate(${style.rotation}deg)`
               }} />
             </div>
          </div>
        </div>
      );
    }
    
    // Add the indicator
    if (hasHiddenContent) {
      lines.push(
        <div key="more-indicator" className="more-indicator" title="Resize window to see more">
          ...
        </div>
      );
    }

    return lines;
  };

  return (
    <div className="app-container">
      <div className="muji-pad">
        
        <div className="drag-header"></div>

        <div className="paper-content" ref={contentRef}>
            <motion.div
              key={activePages[getDataPageIndex(currentPage === 0 ? 1 : currentPage)]?.id || 'empty'}
              initial={{ opacity: 1 }} 
            >
              {renderLines()}
            </motion.div>
        </div>

        {/* Frosted Cover (Page 0) */}
        <AnimatePresence>
          {currentPage === 0 && (
            <motion.div 
              className="frosted-cover"
              onClick={() => setCurrentPage(1)}
              initial={{ opacity: 0, backdropFilter: "blur(0px)" }}
              animate={{ opacity: 1, backdropFilter: "blur(1.5px)" }}
              exit={{ opacity: 0, backdropFilter: "blur(0px)" }}
              transition={{ duration: 0.4 }}
            >
              <div className="cover-tape-strip">MUYU NOTE</div>
              
              <div className="sticky-note">
                <div style={{ fontSize: '0.9rem', opacity: 0.6, marginBottom: 5 }}>Memo</div>
                <div>Simplicity<br/>is nature.</div>
              </div>

            </motion.div>
          )}
        </AnimatePresence>

        {/* Undo Toast with Timer */}
        <AnimatePresence>
          {showUndo && (
            <motion.div 
              className="undo-toast"
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              onClick={handleUndo}
            >
              <RotateCcw size={16} />
              <span>Undo ({undoCount}s)</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Bar */}
        <div className="bottom-bar">
          {/* Archive Box Button */}
          <button className="action-btn" onClick={() => setShowArchive(true)} title="Archive Box">
            <Archive size={22} strokeWidth={1.5} />
          </button>
          
          {/* Font Toggle Button */}
          <button className="action-btn" onClick={toggleFont} title="Change Font Style" style={{ marginLeft: 5 }}>
            <Type size={22} strokeWidth={1.5} />
          </button>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flex: 1, justifyContent: 'center' }}>
            <button 
              className="action-btn" 
              onClick={() => setCurrentPage(p => Math.max(0, p - 1))}
              disabled={currentPage === 0} 
              style={{ opacity: currentPage === 0 ? 0.3 : 1 }}
            >
              <ChevronLeft size={22} />
            </button>
            
            <span style={{ fontSize: '1rem', color: '#999', minWidth: 20, textAlign:'center', opacity: currentPage === 0 ? 0 : 1 }}>
              {currentPage}
            </span>

            <button 
              className="action-btn" 
              onClick={() => setCurrentPage(p => p + 1)}
            >
              <ChevronRight size={22} />
            </button>
          </div>

          <button 
            className="action-btn" 
            onClick={tearOffPage} 
            title="Tear / Delete Page"
            disabled={currentPage === 0}
            style={{ opacity: currentPage === 0 ? 0.3 : 1 }}
          >
            <Scissors size={22} strokeWidth={1.5} style={{ transform: 'rotate(-90deg)' }} />
          </button>

          <div className="resize-grip"></div>
        </div>

        {/* Archive Slot */}
        <div className={`archive-slot ${showArchive ? 'open' : ''}`}>
          <div style={{padding: '15px 20px', display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom:'1px solid #e0e0e0'}}>
             <h3 style={{color:'#555', fontWeight:'normal'}}>Archived Notes</h3>
             <button className="action-btn" onClick={() => setShowArchive(false)}><X/></button>
          </div>
          <div className="archive-list">
            {archived.length === 0 && <div style={{textAlign:'center', color:'#bbb', marginTop: 50}}>The box is empty.</div>}
            {archived.map(note => (
              <div key={note.id} className="archived-sheet">
                <div style={{fontSize:'0.8rem', color:'#999', marginBottom:8, display:'flex', justifyContent:'space-between'}}>
                  <span>{note.date}</span>
                </div>
                {note.items.filter(i => i.text).map((item, idx) => (
                   <div key={idx} style={{ display:'flex', alignItems:'start', gap:8, marginBottom:4, color: item.completed ? '#aaa': '#444' }}>
                     <div style={{width:6, height:6, border:'1px solid #bbb', borderRadius:1, marginTop:6, flexShrink:0}}></div>
                     <span style={{ textDecoration: item.completed ? 'line-through': 'none', lineHeight: '1.4' }}>{item.text}</span>
                   </div>
                ))}
                <button className="restore-btn" onClick={(e) => { e.stopPropagation(); handleRestore(note.id); }} title="Insert Here">
                  <RotateCcw size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}

export default App;
