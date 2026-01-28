import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';

const API_URL = 'http://localhost:5000/api';

function App() {
  const [view, setView] = useState('readers');
  const [readers, setReaders] = useState([]);
  const [books, setBooks] = useState([]);
  
  // Состояния для форм
  const [newReaderName, setNewReaderName] = useState('');
  const [newReaderId, setNewReaderId] = useState('');
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookAuthor, setNewBookAuthor] = useState('');
  const [newBookCount, setNewBookCount] = useState(1);
  const [selectedBookToIssue, setSelectedBookToIssue] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const readersRes = await axios.get(`${API_URL}/readers`);
      const booksRes = await axios.get(`${API_URL}/books`);
      setReaders(readersRes.data);
      setBooks(booksRes.data);
    } catch (err) {
      console.error("Ошибка загрузки данных", err);
    }
  };

  // действия с чителями
  const addReader = async () => {
    if(!newReaderName || !newReaderId) return alert('Заполните поля');
    try {
      await axios.post(`${API_URL}/readers`, { fullName: newReaderName, cardId: newReaderId });
      setNewReaderName(''); setNewReaderId('');
      fetchData();
    } catch (e) {
      alert(e.response?.data?.error || 'Ошибка');
    }
  };

  const deleteReader = async (id) => {
    if(window.confirm('Удалить читателя?')) {
        await axios.delete(`${API_URL}/readers/${id}`);
        fetchData();
    }
  };
const updateReader = async (id, currentName) => {
    const newName = window.prompt("Введите новое ФИО читателя:", currentName);
    if (newName && newName !== currentName) {
        try {
            await axios.put(`${API_URL}/readers/${id}`, { fullName: newName });
            fetchData(); 
        } catch (e) {
            alert("Ошибка обновления: " + e.message);
        }
    }
  };
  // выдача и возврат
  const issueBook = async (readerId) => {
    if (!selectedBookToIssue) return alert('Выберите книгу');
    try {
      await axios.post(`${API_URL}/readers/${readerId}/issue`, { bookId: selectedBookToIssue });
      fetchData(); // Обновляем данные (кол-во книг и список)
      alert('Книга выдана!');
    } catch (e) {
      // Здесь показываем ошибку: Лимит превышен или дубликат
      alert("ОШИБКА: " + (e.response?.data?.error || 'Неизвестная ошибка'));
    }
  };

  const returnBook = async (readerId, bookId) => {
    try {
      await axios.post(`${API_URL}/readers/${readerId}/return`, { bookId });
      fetchData();
    } catch (e) {
      alert('Ошибка возврата');
    }
  };
  const transferBook = async (fromReaderId, bookId, toReaderId) => {
    if (!toReaderId) return alert('Выберите читателя-получателя');
    if (window.confirm('Перевести книгу этому читателю?')) {
        try {
            await axios.post(`${API_URL}/readers/${fromReaderId}/transfer`, { 
                toReaderId, 
                bookId 
            });
            fetchData();
            alert('Книга успешно переведена!');
        } catch (e) {
            alert("ОШИБКА: " + (e.response?.data?.error || 'Ошибка перевода'));
        }
    }
  };
  const addBook = async () => {
    try {
      await axios.post(`${API_URL}/books`, { 
        author: newBookAuthor, 
        title: newBookTitle, 
        count: parseInt(newBookCount) 
      });
      setNewBookAuthor(''); setNewBookTitle(''); setNewBookCount(1);
      fetchData();
    } catch (e) { alert('Ошибка'); }
  };

  return (
    <div style={{ padding: '20px', fontFamily: 'Arial' }}>
      <header style={{ marginBottom: '20px', borderBottom: '1px solid #ccc' }}>
        <h1>Библиотекаря Панель</h1>
        <button onClick={() => setView('readers')} disabled={view==='readers'}>Читатели</button>
        <button onClick={() => setView('library')} disabled={view==='library'} style={{marginLeft: '10px'}}>Склад Книг</button>
      </header>

      {/* читатели */}
      {view === 'readers' && (
        <div>
          <div style={{ background: '#3a2020', padding: '10px', marginBottom: '20px' }}>
            <h3>Добавить читателя</h3>
            <input placeholder="ФИО" value={newReaderName} onChange={e => setNewReaderName(e.target.value)} />
            <input placeholder="ID (номер билета)" value={newReaderId} onChange={e => setNewReaderId(e.target.value)} />
            <button onClick={addReader}>Добавить</button>
          </div>

          {readers.map(reader => (
            <div key={reader._id} style={{ border: '1px solid #ddd', padding: '10px', marginBottom: '10px', borderRadius: '5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{reader.fullName} (ID: {reader.cardId})</strong>
              
                  <div>
                      {/* НОВАЯ КНОПКА РЕДАКТИРОВАНИЯ */}
                      <button 
                          onClick={() => updateReader(reader._id, reader.fullName)} 
                          style={{ marginRight: '10px', backgroundColor: '#7d26ac' }}
                      >
                          Изменить ФИО
                      </button>

                      <button onClick={() => deleteReader(reader._id)} style={{color:'red'}}>
                          Удалить
                      </button>
                  </div>
              </div>
              
              <div style={{ marginTop: '10px', paddingLeft: '20px' }}>
                <p>Книги на руках ({reader.borrowedBooks.length}):</p>
                <ul>
                  {reader.borrowedBooks.map(b => (
                    <li key={b.bookId} style={{ marginBottom: '5px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{flex: 1}}>- "{b.title}" ({b.author})</span>
                      
                      <button onClick={() => returnBook(reader._id, b.bookId)} style={{ fontSize: '0.8em' }}>
                        Вернуть на склад
                      </button>

                      <div style={{ display: 'flex', gap: '5px', borderLeft: '1px solid #ccc', paddingLeft: '10px' }}>
                        <select id={`transfer-${reader._id}-${b.bookId}`} style={{ fontSize: '0.8em' }}>
                          <option value="">Кому перевести?</option>
                          {/* Показываем всех читателей, КРОМЕ текущего */}
                          {readers.filter(r => r._id !== reader._id).map(other => (
                            <option key={other._id} value={other._id}>{other.fullName}</option>
                          ))}
                        </select>
                        <button 
                          style={{ fontSize: '0.8em', backgroundColor: '#964015' }}
                          onClick={() => {
                            const selectElement = document.getElementById(`transfer-${reader._id}-${b.bookId}`);
                            transferBook(reader._id, b.bookId, selectElement.value);
                          }}
                        >
                          Перевести
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                
                {/* Панель выдачи */}
                <div style={{ marginTop: '10px', borderTop: '1px dashed #ccc', paddingTop: '5px' }}>
                    <select onChange={e => setSelectedBookToIssue(e.target.value)}>
                        <option value="">-- Выберите книгу для выдачи --</option>
                        {books.filter(b => b.currentQuantity > 0).map(b => (
                            <option key={b._id} value={b._id}>
                                {b.title} - {b.author} (Ост: {b.currentQuantity})
                            </option>
                        ))}
                    </select>
                    <button onClick={() => issueBook(reader._id)}>Выдать книгу</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* библиотека */}
      {view === 'library' && (
        <div>
           <div style={{ background: '#065173', padding: '10px', marginBottom: '20px' }}>
            <h3>Добавить новую книгу в фонд</h3>
            <input placeholder="Название" value={newBookTitle} onChange={e => setNewBookTitle(e.target.value)} />
            <input placeholder="Автор" value={newBookAuthor} onChange={e => setNewBookAuthor(e.target.value)} />
            <input type="number" placeholder="Кол-во" value={newBookCount} onChange={e => setNewBookCount(e.target.value)} />
            <button onClick={addBook}>Сохранить</button>
          </div>

          <table border="1" cellPadding="5" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
                <tr>
                    <th>Название</th>
                    <th>Автор</th>
                    <th>Всего</th>
                    <th>В наличии</th>
                </tr>
            </thead>
            <tbody>
                {books.map(b => (
                    <tr key={b._id}>
                        <td>{b.title}</td>
                        <td>{b.author}</td>
                        <td>{b.totalQuantity}</td>
                        <td style={{ fontWeight: 'bold', color: b.currentQuantity === 0 ? 'red' : 'green' }}>
                            {b.currentQuantity}
                        </td>
                    </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default App;