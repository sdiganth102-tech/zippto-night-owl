"""Run with streamlit run docs/streamlit_app.py or use the browser entry point."""
from pathlib import Path
import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(page_title="Night Owl · Zippto",layout="wide",initial_sidebar_state="collapsed")
base=Path(__file__).parent
def source(filename):
    return (base/filename).read_text(encoding="utf8")
st.markdown("""<style>header[data-testid=stHeader]{display:none}
.block-container{padding:0!important;max-width:none!important}iframe{border:none}
body,.stApp{background-color:#f3f6f5}</style>""",unsafe_allow_html=True)
html=source("index.html")
for filename in ["style.css","forecast.css","chat.css","experiments.css"]:
    html=html.replace(f'<link rel="stylesheet" href="{filename}">',"<style>"+source(filename)+"</style>")
html=html.replace("</head>","<script>window.zipptoData="+source("metrics.json")+";</script></head>")
for filename in ["scenario.js","forecast.js","chat-data.js","assistant.js","trends.js","habit-data.js","experiments.js","app.js"]:
    html=html.replace(f'<script src="{filename}"></script>',"<script>"+source(filename)+"</script>")
components.html(html,height=1400,scrolling=True)

