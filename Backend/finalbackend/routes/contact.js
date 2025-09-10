const express = require('express');
const router = express.Router();
const Contact = require('../models/Contact');

// POST - Add contact
router.post('/', async (req, res) => {
    try {
        const { name, email, message } = req.body;
        const newContact = new Contact({ name, email, message });
        await newContact.save();
        res.status(201).json({ message: 'Contact saved successfully', contact: newContact });
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});

// GET - Fetch all contacts
router.get('/', async (req, res) => {
    try {
        const contacts = await Contact.find();
        res.json(contacts);
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;
