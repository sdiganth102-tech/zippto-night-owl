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
html=source("index.html").replace('<link rel="stylesheet" href="style.css">',"<style>"+source("style.css")+"</style>")
html=html.replace('<script src="app.js"></script>',
    "<script>window.zipptoData="+source("metrics.json")+";</script><script>"+source("app.js")+"</script>")
components.html(html,height=1400,scrolling=True)

