const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

const PORT = 5000;
const MAX_BOOKS_PER_READER = 3; // Лимит книг N
const MONGO_URI = 'mongodb://127.0.0.1:27017/library_db'; 

// Книга на складе
const BookSchema = new mongoose.Schema({
    author: String,
    title: String,
    totalQuantity: Number,
    currentQuantity: Number
});
const Book = mongoose.model('Book', BookSchema);

// Читатель
const ReaderSchema = new mongoose.Schema({
    fullName: String,
    cardId: { type: String, unique: true }, // ID читателя
    borrowedBooks: [{
        bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book' },
        title: String,
        author: String,
        issueDate: { type: Date, default: Date.now }
    }]
});
const Reader = mongoose.model('Reader', ReaderSchema);

// ПОДКЛЮЧЕНИЕ К БД
mongoose.connect(MONGO_URI)
    .then(() => console.log('MongoDB connected'))
    .catch(err => console.error('MongoDB error:', err));


// API ROUTES

// 1 Получить все книги
app.get('/api/books', async (req, res) => {
    const books = await Book.find();
    res.json(books);
});

// 2 Добавить книгу в библиотеку
app.post('/api/books', async (req, res) => {
    const { author, title, count } = req.body;
    const newBook = new Book({ 
        author, 
        title, 
        totalQuantity: count, 
        currentQuantity: count 
    });
    await newBook.save();
    res.json(newBook);
});

// 3 Получить читателей
app.get('/api/readers', async (req, res) => {
    const readers = await Reader.find();
    res.json(readers);
});

// 4 Добавить читателя
app.post('/api/readers', async (req, res) => {
    const { fullName, cardId } = req.body;
    try {
        const newReader = new Reader({ fullName, cardId });
        await newReader.save();
        res.json(newReader);
    } catch (e) {
        res.status(400).json({ error: 'Ошибка создания (возможно ID занят)' });
    }
});

// 5 Удалить читателя
app.delete('/api/readers/:id', async (req, res) => {
    try {
        const reader = await Reader.findById(req.params.id);
        
        if (!reader) {
            return res.status(404).json({ error: 'Читатель не найден' });
        }

        if (reader.borrowedBooks.length > 0) {
            for (const bookItem of reader.borrowedBooks) {
                await Book.findByIdAndUpdate(bookItem.bookId, { 
                    $inc: { currentQuantity: 1 }
                });
            }
        }

        await Reader.findByIdAndDelete(req.params.id);

        res.json({ success: true, message: 'Читатель удален, книги возвращены в библиотеку' });

    } catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});

// 6 Редактировать читателя
app.put('/api/readers/:id', async (req, res) => {
    const { fullName } = req.body;
    await Reader.findByIdAndUpdate(req.params.id, { fullName });
    res.json({ success: true });
});

// 7 выдача книги
app.post('/api/readers/:readerId/issue', async (req, res) => {
    const { bookId } = req.body;
    
    try {
        const reader = await Reader.findById(req.params.readerId);
        const book = await Book.findById(bookId);

        if (!reader || !book) return res.status(404).json({ error: 'Читатель или книга не найдены' });

        // Проверка 1: Лимит книг
        if (reader.borrowedBooks.length >= MAX_BOOKS_PER_READER) {
            return res.status(400).json({ error: `Превышен лимит книг (${MAX_BOOKS_PER_READER})` });
        }

        // Проверка 2: Дубликат
        const alreadyHas = reader.borrowedBooks.some(b => b.bookId.toString() === bookId);
        if (alreadyHas) {
            return res.status(400).json({ error: 'У читателя уже есть эта книга' });
        }

        // Проверка 3: Наличие на складе
        if (book.currentQuantity <= 0) {
            return res.status(400).json({ error: 'Книги нет в наличии' });
        }

        // Транзакция
        book.currentQuantity -= 1;
        await book.save();

        reader.borrowedBooks.push({
            bookId: book._id,
            title: book.title,
            author: book.author
        });
        await reader.save();

        res.json(reader);

    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// 8 возврат книги
app.post('/api/readers/:readerId/return', async (req, res) => {
    const { bookId } = req.body;
    
    try {
        const reader = await Reader.findById(req.params.readerId);
        
        const bookIndex = reader.borrowedBooks.findIndex(b => b.bookId.toString() === bookId);
        if (bookIndex === -1) return res.status(404).json({ error: 'Книга не числится за читателем' });

        reader.borrowedBooks.splice(bookIndex, 1);
        await reader.save();

        const book = await Book.findById(bookId);
        if (book) {
            book.currentQuantity += 1;
            await book.save();
        }

        res.json(reader);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

// 9 перевод книги от одного читателя к другому
app.post('/api/readers/:fromReaderId/transfer', async (req, res) => {
    const { toReaderId, bookId } = req.body;

    // Нельзя перевести самому себе
    if (req.params.fromReaderId === toReaderId) {
        return res.status(400).json({ error: 'Нельзя перевести книгу самому себе' });
    }

    try {
        const fromReader = await Reader.findById(req.params.fromReaderId);
        const toReader = await Reader.findById(toReaderId);

        if (!fromReader || !toReader) return res.status(404).json({ error: 'Читатель не найден' });

        // Находим книгу у первого читателя
        const bookIndex = fromReader.borrowedBooks.findIndex(b => b.bookId.toString() === bookId);
        if (bookIndex === -1) return res.status(404).json({ error: 'Книга не найдена у исходного читателя' });

        // --- ПРОВЕРКИ ДЛЯ ВТОРОГО ЧИТАТЕЛЯ ---
        // 1. Лимит книг
        if (toReader.borrowedBooks.length >= MAX_BOOKS_PER_READER) {
            return res.status(400).json({ error: `У принимающего читателя превышен лимит книг (${MAX_BOOKS_PER_READER})` });
        }

        // 2. Дубликат
        const alreadyHas = toReader.borrowedBooks.some(b => b.bookId.toString() === bookId);
        if (alreadyHas) {
            return res.status(400).json({ error: 'У принимающего читателя уже есть эта книга' });
        }

        // --- ПЕРЕВОД ---
        const bookToTransfer = fromReader.borrowedBooks[bookIndex];

        // Удаляем у первого
        fromReader.borrowedBooks.splice(bookIndex, 1);
        await fromReader.save();

        // Добавляем второму
        toReader.borrowedBooks.push(bookToTransfer);
        await toReader.save();

        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});