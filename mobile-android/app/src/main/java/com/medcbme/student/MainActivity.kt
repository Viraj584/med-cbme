package com.medcbme.student

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.medcbme.student.ui.navigation.MedCbmeNavGraph
import com.medcbme.student.ui.theme.MedCbmeTheme
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MedCbmeTheme {
                MedCbmeNavGraph()
            }
        }
    }
}
