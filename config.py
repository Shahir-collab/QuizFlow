import os

class Config:
    SECRET_KEY = 1234  # Change this to a strong random key
    SQLALCHEMY_DATABASE_URI = 'sqlite:///database.db'  # Using SQLite for now
    SQLALCHEMY_TRACK_MODIFICATIONS = False
