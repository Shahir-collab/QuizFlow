from flask import Flask, render_template, request, redirect, url_for, flash, session
from werkzeug.security import generate_password_hash, check_password_hash
from models import db, User, Subject, Chapter, Quiz, Question, Score
import os
from functools import wraps

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', os.urandom(24))
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///quiz_master.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db.init_app(app)

# Create all tables in the database
with app.app_context():
    db.create_all()
    
    # Check if admin user exists, if not create one
    admin = User.query.filter_by(is_admin=True).first()
    if not admin:
        hashed_password = generate_password_hash('admin123')
        admin = User(username='admin', email='admin@quizmaster.com', 
                    password=hashed_password, is_admin=True)
        db.session.add(admin)
        db.session.commit()

# Decorator functions for access control
def admin_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session or not session.get('is_admin', False):
            flash('You need to be logged in as an admin to access this page', 'danger')
            return redirect(url_for('admin_login'))
        return f(*args, **kwargs)
    return decorated_function

def user_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            flash('You need to be logged in to access this page', 'danger')
            return redirect(url_for('user_login'))
        return f(*args, **kwargs)
    return decorated_function

# Authentication Routes
@app.route('/admin/login', methods=['GET', 'POST'])
def admin_login():
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        
        user = User.query.filter_by(username=username, is_admin=True).first()
        
        if user and check_password_hash(user.password, password):
            session['user_id'] = user.id
            session['is_admin'] = True
            flash('Login successful!', 'success')
            return redirect(url_for('admin_dashboard'))
        else:
            flash('Invalid credentials or not an admin', 'danger')
    
    return render_template('admin_login.html')

@app.route('/user/login', methods=['GET', 'POST'])
def user_login():
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        
        user = User.query.filter_by(username=username, is_admin=False).first()
        
        if user and check_password_hash(user.password, password) and user.is_active:
            session['user_id'] = user.id
            session['is_admin'] = False
            flash('Login successful!', 'success')
            return redirect(url_for('user_dashboard'))
        elif user and not user.is_active:
            flash('Your account is blocked. Please contact the administrator.', 'danger')
        else:
            flash('Invalid credentials', 'danger')
    
    return render_template('user_login.html')

@app.route('/user/register', methods=['GET', 'POST'])
def user_register():
    if request.method == 'POST':
        username = request.form.get('username')
        email = request.form.get('email')
        password = request.form.get('password')
        confirm_password = request.form.get('confirm_password')
        
        # Validation
        if password != confirm_password:
            flash('Passwords do not match', 'danger')
            return redirect(url_for('user_register'))
            
        existing_user = User.query.filter_by(username=username).first()
        if existing_user:
            flash('Username already exists', 'danger')
            return redirect(url_for('user_register'))
        
        existing_email = User.query.filter_by(email=email).first()
        if existing_email:
            flash('Email already registered', 'danger')
            return redirect(url_for('user_register'))
        
                # Continuing from the previous app.py code:
        
        hashed_password = generate_password_hash(password)
        new_user = User(username=username, email=email, password=hashed_password, is_admin=False)
        
        db.session.add(new_user)
        db.session.commit()
        
        flash('Registration successful! Please login to continue.', 'success')
        return redirect(url_for('user_login'))
    
    return render_template('user_register.html')

@app.route('/logout')
def logout():
    session.clear()
    flash('You have been logged out successfully', 'info')
    return redirect(url_for('user_login'))

# Dashboard Routes
@app.route('/admin/dashboard')
@admin_required
def admin_dashboard():
    users = User.query.filter_by(is_admin=False).all()
    subjects = Subject.query.all()
    
    return render_template('admin_dashboard.html', users=users, subjects=subjects)

@app.route('/user/dashboard')
@user_required
def user_dashboard():
    user_id = session.get('user_id')
    user = User.query.get_or_404(user_id)
    subjects = Subject.query.all()
    
    return render_template('user_dashboard.html', user=user, subjects=subjects)

# User Management Routes
@app.route('/admin/user/<int:user_id>/block')
@admin_required
def block_user(user_id):
    user = User.query.get_or_404(user_id)
    
    if user.is_admin:
        flash('Cannot block an admin user', 'danger')
        return redirect(url_for('admin_dashboard'))
    
    user.is_active = False
    db.session.commit()
    
    flash(f'User {user.username} has been blocked', 'success')
    return redirect(url_for('admin_dashboard'))

@app.route('/admin/user/<int:user_id>/unblock')
@admin_required
def unblock_user(user_id):
    user = User.query.get_or_404(user_id)
    user.is_active = True
    db.session.commit()
    
    flash(f'User {user.username} has been unblocked', 'success')
    return redirect(url_for('admin_dashboard'))

# Subject CRUD Routes
@app.route('/admin/subject/create', methods=['GET', 'POST'])
@admin_required
def create_subject():
    if request.method == 'POST':
        name = request.form.get('name')
        description = request.form.get('description')
        
        # Validation
        if not name:
            flash('Subject name is required', 'danger')
            return redirect(url_for('create_subject'))
        
        existing_subject = Subject.query.filter_by(name=name).first()
        if existing_subject:
            flash('A subject with this name already exists', 'danger')
            return redirect(url_for('create_subject'))
        
        new_subject = Subject(name=name, description=description)
        db.session.add(new_subject)
        db.session.commit()
        
        flash('Subject created successfully', 'success')
        return redirect(url_for('admin_dashboard'))
    
    return render_template('create_subject.html')

@app.route('/admin/subject/<int:subject_id>/edit', methods=['GET', 'POST'])
@admin_required
def edit_subject(subject_id):
    subject = Subject.query.get_or_404(subject_id)
    
    if request.method == 'POST':
        name = request.form.get('name')
        description = request.form.get('description')
        
        # Validation
        if not name:
            flash('Subject name is required', 'danger')
            return redirect(url_for('edit_subject', subject_id=subject_id))
        
        existing_subject = Subject.query.filter(Subject.id != subject_id, Subject.name == name).first()
        if existing_subject:
            flash('A subject with this name already exists', 'danger')
            return redirect(url_for('edit_subject', subject_id=subject_id))
        
        subject.name = name
        subject.description = description
        
        db.session.commit()
        
        flash('Subject updated successfully', 'success')
        return redirect(url_for('admin_dashboard'))
    
    return render_template('edit_subject.html', subject=subject)

@app.route('/admin/subject/<int:subject_id>/delete')
@admin_required
def delete_subject(subject_id):
    subject = Subject.query.get_or_404(subject_id)
    
    db.session.delete(subject)
    db.session.commit()
    
    flash('Subject deleted successfully', 'success')
    return redirect(url_for('admin_dashboard'))

# Chapter CRUD Routes
@app.route('/admin/chapter/create', methods=['GET', 'POST'])
@admin_required
def create_chapter():
    subjects = Subject.query.all()
    
    if not subjects:
        flash('Please create a subject first', 'warning')
        return redirect(url_for('create_subject'))
    
    if request.method == 'POST':
        name = request.form.get('name')
        description = request.form.get('description')
        subject_id = request.form.get('subject_id')
        
        # Validation
        if not name or not subject_id:
            flash('Chapter name and subject are required', 'danger')
            return redirect(url_for('create_chapter'))
        
        subject = Subject.query.get(subject_id)
        if not subject:
            flash('Selected subject does not exist', 'danger')
            return redirect(url_for('create_chapter'))
        
        new_chapter = Chapter(name=name, description=description, subject_id=subject_id)
        db.session.add(new_chapter)
        db.session.commit()
        
        flash('Chapter created successfully', 'success')
        return redirect(url_for('admin_dashboard'))
    
    return render_template('create_chapter.html', subjects=subjects)

@app.route('/admin/chapter/<int:chapter_id>/edit', methods=['GET', 'POST'])
@admin_required
def edit_chapter(chapter_id):
    chapter = Chapter.query.get_or_404(chapter_id)
    subjects = Subject.query.all()
    
    if request.method == 'POST':
        name = request.form.get('name')
        description = request.form.get('description')
        subject_id = request.form.get('subject_id')
        
        # Validation
        if not name or not subject_id:
            flash('Chapter name and subject are required', 'danger')
            return redirect(url_for('edit_chapter', chapter_id=chapter_id))
        
        subject = Subject.query.get(subject_id)
        if not subject:
            flash('Selected subject does not exist', 'danger')
            return redirect(url_for('edit_chapter', chapter_id=chapter_id))
        
        chapter.name = name
        chapter.description = description
        chapter.subject_id = subject_id
        
        db.session.commit()
        
        flash('Chapter updated successfully', 'success')
        return redirect(url_for('admin_dashboard'))
    
    return render_template('edit_chapter.html', chapter=chapter, subjects=subjects)

@app.route('/admin/chapter/<int:chapter_id>/delete')
@admin_required
def delete_chapter(chapter_id):
    chapter = Chapter.query.get_or_404(chapter_id)
    
    db.session.delete(chapter)
    db.session.commit()
    
    flash('Chapter deleted successfully', 'success')
    return redirect(url_for('admin_dashboard'))

# Quiz CRUD Routes
@app.route('/admin/quiz/create', methods=['GET', 'POST'])
@admin_required
def create_quiz():
    chapters = Chapter.query.all()
    
    if not chapters:
        flash('Please create a chapter first', 'warning')
        return redirect(url_for('create_chapter'))
    
    if request.method == 'POST':
        title = request.form.get('title')
        description = request.form.get('description')
        time_limit = request.form.get('time_limit')
        pass_percentage = request.form.get('pass_percentage')
        chapter_id = request.form.get('chapter_id')
        
        # Validation
        if not title or not chapter_id:
            flash('Quiz title and chapter are required', 'danger')
            return redirect(url_for('create_quiz'))
        
        chapter = Chapter.query.get(chapter_id)
        if not chapter:
            flash('Selected chapter does not exist', 'danger')
            return redirect(url_for('create_quiz'))
        
        new_quiz = Quiz(
            title=title,
            description=description,
            time_limit=time_limit,
            pass_percentage=pass_percentage,
            chapter_id=chapter_id
        )
        
        db.session.add(new_quiz)
        db.session.commit()
        
        flash('Quiz created successfully', 'success')
        return redirect(url_for('admin_dashboard'))
    
    return render_template('create_quiz.html', chapters=chapters)

@app.route('/admin/quiz/<int:quiz_id>/edit', methods=['GET', 'POST'])
@admin_required
def edit_quiz(quiz_id):
    quiz = Quiz.query.get_or_404(quiz_id)
    chapters = Chapter.query.all()
    
    if request.method == 'POST':
        title = request.form.get('title')
        description = request.form.get('description')
        time_limit = request.form.get('time_limit')
        pass_percentage = request.form.get('pass_percentage')
        chapter_id = request.form.get('chapter_id')
        is_active = 'is_active' in request.form
        
        # Validation
        if not title or not chapter_id:
            flash('Quiz title and chapter are required', 'danger')
            return redirect(url_for('edit_quiz', quiz_id=quiz_id))
        
        chapter = Chapter.query.get(chapter_id)
        if not chapter:
            flash('Selected chapter does not exist', 'danger')
            return redirect(url_for('edit_quiz', quiz_id=quiz_id))
        
        quiz.title = title
        quiz.description = description
        quiz.time_limit = time_limit
        quiz.pass_percentage = pass_percentage
        quiz.chapter_id = chapter_id
        quiz.is_active = is_active
        
        db.session.commit()
        
        flash('Quiz updated successfully', 'success')
        return redirect(url_for('admin_dashboard'))
    
    return render_template('edit_quiz.html', quiz=quiz, chapters=chapters)

@app.route('/admin/quiz/<int:quiz_id>/delete')
@admin_required
def delete_quiz(quiz_id):
    quiz = Quiz.query.get_or_404(quiz_id)
    
    db.session.delete(quiz)
    db.session.commit()
    
    flash('Quiz deleted successfully', 'success')
    return redirect(url_for('admin_dashboard'))

# Question CRUD Routes
@app.route('/admin/question/create', methods=['GET', 'POST'])
@admin_required
def create_question():
    quizzes = Quiz.query.all()
    
    if not quizzes:
        flash('Please create a quiz first', 'warning')
        return redirect(url_for('create_quiz'))
    
    if request.method == 'POST':
        question_text = request.form.get('question_text')
        option_a = request.form.get('option_a')
        option_b = request.form.get('option_b')
        option_c = request.form.get('option_c')
        option_d = request.form.get('option_d')
        correct_answer = request.form.get('correct_answer')
        points = request.form.get('points', 1)
        quiz_id = request.form.get('quiz_id')
        
        # Validation
        if not all([question_text, option_a, option_b, option_c, option_d, correct_answer, quiz_id]):
            flash('All fields are required', 'danger')
            return redirect(url_for('create_question'))
        
        if correct_answer not in ['A', 'B', 'C', 'D']:
            flash('Correct answer must be A, B, C, or D', 'danger')
            return redirect(url_for('create_question'))
        
        quiz = Quiz.query.get(quiz_id)
        if not quiz:
            flash('Selected quiz does not exist', 'danger')
            return redirect(url_for('create_question'))
        
        new_question = Question(
            question_text=question_text,
            option_a=option_a,
            option_b=option_b,
            option_c=option_c,
            option_d=option_d,
            correct_answer=correct_answer,
            points=points,
            quiz_id=quiz_id
        )
        
        db.session.add(new_question)
        db.session.commit()
        
        flash('Question created successfully', 'success')
        return redirect(url_for('admin_dashboard'))
    
    return render_template('create_question.html', quizzes=quizzes)

@app.route('/admin/question/<int:question_id>/edit', methods=['GET', 'POST'])
@admin_required
def edit_question(question_id):
    question = Question.query.get_or_404(question_id)
    quizzes = Quiz.query.all()
    
    if request.method == 'POST':
        question_text = request.form.get('question_text')
        option_a = request.form.get('option_a')
        option_b = request.form.get('option_b')
        option_c = request.form.get('option_c')
        option_d = request.form.get('option_d')
        correct_answer = request.form.get('correct_answer')
        points = request.form.get('points', 1)
        quiz_id = request.form.get('quiz_id')
        
        # Validation
        if not all([question_text, option_a, option_b, option_c, option_d, correct_answer, quiz_id]):
            flash('All fields are required', 'danger')
            return redirect(url_for('edit_question', question_id=question_id))
        
        if correct_answer not in ['A', 'B', 'C', 'D']:
            flash('Correct answer must be A, B, C, or D', 'danger')
            return redirect(url_for('edit_question', question_id=question_id))
        
        quiz = Quiz.query.get(quiz_id)
        if not quiz:
            flash('Selected quiz does not exist', 'danger')
            return redirect(url_for('edit_question', question_id=question_id))
        
        question.question_text = question_text
        question.option_a = option_a
        question.option_b = option_b
        question.option_c = option_c
        question.option_d = option_d
        question.correct_answer = correct_answer
        question.points = points
        question.quiz_id = quiz_id
        
        db.session.commit()
        
        flash('Question updated successfully', 'success')
        return redirect(url_for('admin_dashboard'))
    
    return render_template('edit_question.html', question=question, quizzes=quizzes)

@app.route('/admin/question/<int:question_id>/delete')
@admin_required
def delete_question(question_id):
    question = Question.query.get_or_404(question_id)
    
    db.session.delete(question)
    db.session.commit()
    
    flash('Question deleted successfully', 'success')
    return redirect(url_for('admin_dashboard'))

# Score Management
@app.route('/admin/score/create', methods=['POST'])
@admin_required
def create_score():
    user_id = request.form.get('user_id')
    quiz_id = request.form.get('quiz_id')
    score_value = request.form.get('score')
    total_possible = request.form.get('total_possible')
    
    # Validation
    if not all([user_id, quiz_id, score_value, total_possible]):
        flash('All fields are required', 'danger')
        return redirect(url_for('admin_dashboard'))
    
    try:
        score_value = int(score_value)
        total_possible = int(total_possible)
        
        if score_value < 0 or total_possible <= 0 or score_value > total_possible:
            raise ValueError("Invalid score values")
        
        percentage = (score_value / total_possible) * 100
        
        new_score = Score(
            user_id=user_id,
            quiz_id=quiz_id,
            score=score_value,
            total_possible=total_possible,
            percentage=percentage
        )
        
        db.session.add(new_score)
        db.session.commit()
        
        flash('Score recorded successfully', 'success')
    except ValueError:
        flash('Invalid score values', 'danger')
    except Exception as e:
        flash(f'Error: {str(e)}', 'danger')
    
    return redirect(url_for('admin_dashboard'))

# Search functionality
@app.route('/admin/search', methods=['GET'])
@admin_required
def search():
    search_term = request.args.get('search_term', '')
    search_type = request.args.get('search_type', 'users')
    
    if not search_term:
        flash('Please enter a search term', 'warning')
        return redirect(url_for('admin_dashboard'))
    
    results = []
    
    if search_type == 'users':
        results = User.query.filter(
            (User.username.ilike(f'%{search_term}%')) | 
            (User.email.ilike(f'%{search_term}%'))
        ).filter_by(is_admin=False).all()
    elif search_type == 'subjects':
        results = Subject.query.filter(
            (Subject.name.ilike(f'%{search_term}%')) | 
            (Subject.description.ilike(f'%{search_term}%'))
        ).all()
    elif search_type == 'quizzes':
        results = Quiz.query.filter(
            (Quiz.title.ilike(f'%{search_term}%')) | 
            (Quiz.description.ilike(f'%{search_term}%'))
        ).all()
    
    return render_template('search_results.html', 
                          results=results, 
                          search_term=search_term, 
                          search_type=search_type)

# User quiz taking functionality
@app.route('/subject/<int:subject_id>')
@user_required
def subject_detail(subject_id):
    subject = Subject.query.get_or_404(subject_id)
    return render_template('subject_detail.html', subject=subject)

@app.route('/chapter/<int:chapter_id>')
@user_required
def chapter_detail(chapter_id):
    chapter = Chapter.query.get_or_404(chapter_id)
    return render_template('chapter_detail.html', chapter=chapter)

@app.route('/quiz/<int:quiz_id>')
@user_required
def take_quiz(quiz_id):
    quiz = Quiz.query.get_or_404(quiz_id)
    
    if not quiz.is_active:
        flash('This quiz is currently not available', 'warning')
        return redirect(url_for('user_dashboard'))
    
    return render_template('take_quiz.html', quiz=quiz)

@app.route('/quiz/<int:quiz_id>/submit', methods=['POST'])
@user_required
def submit_quiz(quiz_id):
    quiz = Quiz.query.get_or_404(quiz_id)
    user_id = session.get('user_id')
    
    if not quiz.is_active:
        flash('This quiz is currently not available', 'warning')
        return redirect(url_for('user_dashboard'))
    
    questions = Question.query.filter_by(quiz_id=quiz_id).all()
    score_value = 0
    total_possible = sum(question.points for question in questions)
    
    for question in questions:
        user_answer = request.form.get(f'question_{question.id}')
        if user_answer and user_answer == question.correct_answer:
            score_value += question.points
    
    percentage = (score_value / total_possible) * 100 if total_possible > 0 else 0
    
    new_score = Score(
        user_id=user_id,
        quiz_id=quiz_id,
        score=score_value,
        total_possible=total_possible,
        percentage=percentage
    )
    
    db.session.add(new_score)
    db.session.commit()
    
    return render_template('quiz_result.html', 
                          score=new_score, 
                          quiz=quiz, 
                          passed=(percentage >= quiz.pass_percentage))

if __name__ == '__main__':
    app.run(debug=True)