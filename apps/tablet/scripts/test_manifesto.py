import contextlib
import io
from pathlib import Path
import runpy
import unittest
from xml.etree import ElementTree

modulo = runpy.run_path(str(Path(__file__).with_name("verificar-manifesto.py")))
verificar = modulo["verificar"]
android = modulo["ANDROID"]


class ManifestoTest(unittest.TestCase):
    def setUp(self):
        self.xml = ElementTree.fromstring("""
        <manifest package="br.com.fonema.app" xmlns:android="http://schemas.android.com/apk/res/android">
          <uses-permission android:name="android.permission.INTERNET"/>
          <uses-permission android:name="android.permission.RECORD_AUDIO"/>
          <application android:allowBackup="false" android:usesCleartextTraffic="false">
            <activity android:name="br.com.fonema.app.MainActivity" android:exported="true"
                      android:screenOrientation="portrait">
              <intent-filter><data android:scheme="fonema"/></intent-filter>
            </activity>
          </application>
        </manifest>""")
        self.activity = self.xml.find("application/activity")

    def conferir(self):
        with contextlib.redirect_stdout(io.StringIO()):
            verificar(self.xml)

    def test_retrato_expo_e_bundletool(self):
        self.conferir()
        self.activity.set(android + "screenOrientation", "1")
        self.conferir()
        self.activity.set(android + "screenOrientation", "0")
        with self.assertRaisesRegex(SystemExit, "Orientação"):
            self.conferir()

    def test_permissao_extra(self):
        extra = ElementTree.SubElement(self.xml, "uses-permission-sdk-23")
        extra.set(android + "name", "android.permission.SYSTEM_ALERT_WINDOW")
        with self.assertRaisesRegex(SystemExit, "SYSTEM_ALERT_WINDOW"):
            self.conferir()

    def test_entrada_extra(self):
        self.activity.find("intent-filter/data").set(android + "scheme", "http")
        with self.assertRaisesRegex(SystemExit, "Esquema"):
            self.conferir()


if __name__ == "__main__":
    unittest.main()
