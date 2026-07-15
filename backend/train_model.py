import os
import json
import re
import time
from datetime import datetime
from tqdm import tqdm
import pandas as pd
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score

# Path configurations relative to backend directory
TRAIN_PATH = "../dataset/train-v1.1.json"
DEV_PATH = "../dataset/dev-v1.1.json"
METRICS_PATH = "vector_db/model_metrics.json"

def clean_text(text):
    return text.lower().strip()

def split_into_sentences(text):
    """Simple sentence splitter using regex."""
    sentences = re.split(r'(?<!\w\.\w.)(?<![A-Z][a-z]\.)(?<=\.|\?|\!)\s', text)
    return [s.strip() for s in sentences if s.strip()]

def load_squad_data(filepath, limit_articles=10):
    """Parses SQuAD JSON file structure."""
    if not os.path.exists(filepath):
        # Fallback to local datasets/ folder if called from root context
        fallback = os.path.join("datasets", os.path.basename(filepath))
        if os.path.exists(fallback):
            filepath = fallback
        else:
            raise FileNotFoundError(f"Dataset file not found at: {filepath}")

    print(f"Loading {filepath}...")
    with open(filepath, 'r', encoding='utf-8') as f:
        squad = json.load(f)

    samples = []
    articles = squad["data"][:limit_articles]
    
    for article in tqdm(articles, desc="Parsing Articles"):
        for paragraph in article["paragraphs"]:
            context = paragraph["context"]
            sentences = split_into_sentences(context)
            
            for qa in paragraph["qas"]:
                question = qa["question"]
                answers = [ans["text"] for ans in qa["answers"]]
                
                for sentence in sentences:
                    label = 0
                    for answer in answers:
                        if answer.lower() in sentence.lower():
                            label = 1
                            break
                    
                    samples.append({
                        "context": context,
                        "question": question,
                        "sentence": sentence,
                        "label": label,
                        "answers": answers
                    })
                    
    return pd.DataFrame(samples)

def extract_features(df, vectorizer, is_train=True):
    """Extracts machine learning features for sentence retrieval."""
    print("Extracting features (TF-IDF vector representations)...")
    
    if is_train:
        corpus = pd.concat([df["sentence"], df["question"]]).unique()
        vectorizer.fit(corpus)

    q_tfidf = vectorizer.transform(df["question"])
    s_tfidf = vectorizer.transform(df["sentence"])
    
    similarities = np.array([
        q_row.dot(s_row.T).toarray()[0][0] 
        for q_row, s_row in zip(q_tfidf, s_tfidf)
    ])
    
    overlaps = []
    for q, s in zip(df["question"], df["sentence"]):
        q_words = set(clean_text(q).split())
        s_words = set(clean_text(s).split())
        overlap = len(q_words.intersection(s_words)) / (len(q_words) + 1e-9)
        overlaps.append(overlap)
        
    overlaps = np.array(overlaps)
    X = np.stack([similarities, overlaps], axis=1)
    y = df["label"].values
    
    return X, y

def train_and_evaluate():
    print("=" * 60)
    print("SQuAD v1.1 QA Sentence Retrieval Model Trainer")
    print("=" * 60)
    
    # 1. Load data
    try:
        # Fit on 15 articles to speed up training inside background requests
        train_df = load_squad_data(TRAIN_PATH, limit_articles=15)
        dev_df = load_squad_data(DEV_PATH, limit_articles=3)
    except Exception as e:
        print(f"\n[Error] Unable to load dataset: {e}")
        return False

    print(f"\nLoaded {len(train_df)} training samples and {len(dev_df)} dev evaluation samples.")

    # 2. Feature Extraction
    vectorizer = TfidfVectorizer(max_features=1500, stop_words='english')
    X_train, y_train = extract_features(train_df, vectorizer, is_train=True)
    X_dev, y_dev = extract_features(dev_df, vectorizer, is_train=False)

    # 3. Model Training
    print("\nFitting Logistic Regression Classifier...")
    start_time = time.time()
    
    model = LogisticRegression(class_weight='balanced')
    model.fit(X_train, y_train)
    
    training_time = time.time() - start_time
    print(f"Training completed successfully in {training_time:.2f} seconds.")

    # 4. Predictions & Evaluation
    print("\nRunning evaluation...")
    y_pred = model.predict(X_dev)
    
    accuracy = float(accuracy_score(y_dev, y_pred))
    precision = float(precision_score(y_dev, y_pred, zero_division=0))
    recall = float(recall_score(y_dev, y_pred, zero_division=0))
    f1 = float(f1_score(y_dev, y_pred, zero_division=0))
    
    metrics = {
        "status": "success",
        "accuracy": accuracy,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "training_time": round(training_time, 2),
        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    }

    # Save metrics JSON to vector_db/
    os.makedirs(os.path.dirname(METRICS_PATH), exist_ok=True)
    with open(METRICS_PATH, "w") as f:
        json.dump(metrics, f, indent=2)
        
    print("\nMetrics written successfully to:", METRICS_PATH)
    return True

if __name__ == "__main__":
    train_and_evaluate()
